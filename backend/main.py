from fastapi import FastAPI, Depends, HTTPException, UploadFile, File, Form, BackgroundTasks
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session
from typing import List
from database import engine, get_db, Base
import models
import schemas
import storage
import workflow
import audit
import search
import lifecycle
import io
import auth
import asyncio
import datetime
import time
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordRequestForm
from contextlib import asynccontextmanager

def _normalize_doc_class(value: str) -> str:
    return "".join((value or "").strip().lower().replace("-", " ").replace("_", " ").split())

def _canonical_doc_class(value: str) -> str:
    key = _normalize_doc_class(value)
    alias_map = {
        "quotation": "quotation",
        "ใบเสนอราคา": "quotation",
        "invoice": "invoice",
        "ใบแจ้งหนี้": "invoice",
        "bill": "invoice",
        "receipt": "receipt",
        "ใบเสร็จ": "receipt",
        "purchaseorder": "po",
        "po": "po",
        "ใบสั่งซื้อ": "po",
        "bankstatement": "bankstatement",
        "statement": "bankstatement",
        "รายการเดินบัญชี": "bankstatement",
        "idcard": "idcard",
        "บัตรประชาชน": "idcard",
        "kycform": "kyc",
        "kyc": "kyc",
    }
    return alias_map.get(key, key)

def _find_matching_rule_for_doc_class(db: Session, doc_class_raw: str):
    from sqlalchemy import func

    value = (doc_class_raw or "").strip()
    if not value:
        return None

    # 1) Exact match
    rule = db.query(models.WorkflowRule).filter(
        models.WorkflowRule.document_class == value,
        models.WorkflowRule.is_active == True
    ).first()
    if rule:
        return rule

    # 2) Case-insensitive + trimmed match
    rule = db.query(models.WorkflowRule).filter(
        func.lower(func.trim(models.WorkflowRule.document_class)) == value.lower(),
        models.WorkflowRule.is_active == True
    ).first()
    if rule:
        return rule

    # 3) Canonical alias match (TH/EN)
    canonical = _canonical_doc_class(value)
    candidates = db.query(models.WorkflowRule).filter(models.WorkflowRule.is_active == True).all()
    matched = next((r for r in candidates if _canonical_doc_class(r.document_class) == canonical), None)
    if matched:
        return matched

    # 4) Default rule fallback
    return db.query(models.WorkflowRule).filter(
        models.WorkflowRule.is_active == True,
        models.WorkflowRule.apply_as_default == True
    ).order_by(models.WorkflowRule.id.desc()).first()

def run_migrations(conn):
    """Safely add new columns to existing tables using ALTER TABLE IF NOT EXISTS."""
    from sqlalchemy import text
    migrations = [
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS version INTEGER DEFAULT 1 NOT NULL",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS parent_document_id INTEGER",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS retention_days INTEGER",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS expires_at TIMESTAMP",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS archived BOOLEAN DEFAULT FALSE NOT NULL",
        "ALTER TABLE documents ADD COLUMN IF NOT EXISTS extracted_data JSONB",
        # Phase 8: Dynamic Workflow
        "ALTER TABLE approval_requests ADD COLUMN IF NOT EXISTS workflow_rule_id INTEGER",
        "ALTER TABLE approval_requests ADD COLUMN IF NOT EXISTS current_step_order INTEGER DEFAULT 1",
        # Phase 9: Submitter restriction
        "ALTER TABLE workflow_rules ADD COLUMN IF NOT EXISTS allowed_submitter_id INTEGER",
        "ALTER TABLE workflow_rules ADD COLUMN IF NOT EXISTS allowed_submitter_role VARCHAR",
        # Phase 10: Default workflow fallback
        "ALTER TABLE workflow_rules ADD COLUMN IF NOT EXISTS apply_as_default BOOLEAN DEFAULT FALSE NOT NULL",
    ]
    for sql in migrations:
        try:
            conn.execute(text(sql))
            conn.commit()
        except Exception as e:
            print(f"[Migration] Skipped or Failed: {e}")

def create_initial_admin():
    try:
        db = next(get_db())
        admin_user = db.query(models.User).filter(models.User.username == "admin").first()
        if not admin_user:
            hashed_password = auth.get_password_hash("admin123")
            admin_user = models.User(username="admin", hashed_password=hashed_password, role="admin")
            db.add(admin_user)
            db.commit()
            print("[Init] Created default admin user: admin / admin123")
    except Exception as e:
        print(f"[Init] Error creating admin: {e}")

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Wait for DB to be ready
    retries = 5
    while retries > 0:
        try:
            with engine.connect() as conn:
                print("[Init] Connected to database.")
                Base.metadata.create_all(bind=engine)
                run_migrations(conn)
            create_initial_admin()
            break
        except Exception as e:
            print(f"[Init] Database not ready yet ({e}). Retrying in 5s... ({retries} left)")
            retries -= 1
            time.sleep(5)
    yield

app = FastAPI(title="Banking DMS API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Background auto-archive scheduler ────────────────────────────────────────
async def daily_archive_task():
    while True:
        await asyncio.sleep(86400)  # 24 hours
        db = next(get_db())
        count = lifecycle.archive_expired_documents(db)
        if count:
            print(f"[Scheduler] Auto-archived {count} expired documents")

@app.on_event("startup")
async def startup_event():
    asyncio.create_task(daily_archive_task())

def process_document_background(db_document_id: int, file_bytes: bytes, content_type: str):    
    # Delegate to workflow orchestrator
    db = next(get_db())
    workflow.process_document_workflow(db, db_document_id, file_bytes, content_type)

@app.post("/token", response_model=schemas.Token)
async def login_for_access_token(form_data: OAuth2PasswordRequestForm = Depends(), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.username == form_data.username).first()
    if not user or not auth.verify_password(form_data.password, user.hashed_password):
        raise HTTPException(
            status_code=401,
            detail="Incorrect username or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    access_token = auth.create_access_token(data={"sub": user.username})
    return {"access_token": access_token, "token_type": "bearer"}


@app.post("/logout", response_model=schemas.LogoutResponse)
async def logout_endpoint(_current_user: models.User = Depends(auth.get_current_user)):
    """
    Acknowledge client logout. JWTs are not revoked server-side; discard the token in the client.
    """
    return schemas.LogoutResponse(
        message="Logout OK. Remove the bearer token on the client; it is not invalidated server-side.",
        token_revoked=False,
    )


@app.get("/users/me", response_model=schemas.UserResponse)
async def read_users_me(current_user: models.User = Depends(auth.get_current_user)):
    return current_user

@app.post("/users/", response_model=schemas.UserResponse)
async def create_user(user: schemas.UserCreate, current_admin: models.User = Depends(auth.get_current_admin), db: Session = Depends(get_db)):
    db_user = db.query(models.User).filter(models.User.username == user.username).first()
    if db_user:
        raise HTTPException(status_code=400, detail="Username already registered")
    
    hashed_password = auth.get_password_hash(user.password)
    new_user = models.User(username=user.username, hashed_password=hashed_password, role=user.role)
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@app.get("/users/", response_model=list[schemas.UserResponse])
async def list_users(current_admin: models.User = Depends(auth.get_current_admin), db: Session = Depends(get_db)):
    return db.query(models.User).all()

@app.delete("/users/{user_id}")
async def delete_user(user_id: int, current_admin: models.User = Depends(auth.get_current_admin), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    if user.username == "admin":
        raise HTTPException(status_code=400, detail="Cannot delete the default admin account")
    if user.id == current_admin.id:
        raise HTTPException(status_code=400, detail="Cannot delete your own account")
    db.delete(user)
    db.commit()
    return {"message": f"User '{user.username}' deleted successfully"}

@app.patch("/users/{user_id}/password")
async def change_user_password(user_id: int, body: schemas.ChangePasswordRequest, current_admin: models.User = Depends(auth.get_current_admin), db: Session = Depends(get_db)):
    user = db.query(models.User).filter(models.User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    user.hashed_password = auth.get_password_hash(body.new_password)
    db.commit()
    return {"message": f"Password for '{user.username}' updated successfully"}


@app.post("/upload/", response_model=schemas.DocumentResponse)
async def upload_document(
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    customer_id: str = Form(None),
    retention_days: int = Form(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    file_content = await file.read()
    file_stream = io.BytesIO(file_content)

    try:
        storage_path = storage.upload_file(file_stream, file.filename, file.content_type)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Storage error: {str(e)}")

    # Compute expiry date
    expires_at = None
    if retention_days:
        expires_at = datetime.datetime.utcnow() + datetime.timedelta(days=retention_days)

    # Normalize file_type to short extension (e.g. 'pdf')
    ext = file.filename.split('.')[-1].lower() if '.' in file.filename else file.content_type.split('/')[-1].lower()
    if ext == "jpeg": ext = "jpg"

    db_document = models.Document(
        filename=file.filename,
        file_type=ext,
        storage_path=storage_path,
        customer_id=customer_id,
        status="uploaded",
        retention_days=retention_days,
        expires_at=expires_at,
    )
    db.add(db_document)
    db.commit()
    db.refresh(db_document)

    # Log initial upload
    audit.log_event(db, db_document.id, "DOCUMENT_UPLOADED", "User/API", f"Uploaded file: {file.filename}")
    
    # Run Workflow in Background
    background_tasks.add_task(
        process_document_background, 
        db_document.id, 
        file_content, 
        file.content_type
    )
    
    return db_document

@app.get("/documents/", response_model=list[schemas.DocumentResponse])
async def list_documents(
    skip: int = 0,
    limit: int = 10,
    db: Session = Depends(get_db),
    _current_user: models.User = Depends(auth.get_current_user),
):
    docs = db.query(models.Document).offset(skip).limit(limit).all()
    return docs

@app.get("/search/")
async def search_dms(q: str, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        os_results = search.search_documents(q)
        # Cross-reference with PostgreSQL to get full data and filter archived
        doc_ids = [r.get('document_id') for r in os_results if r.get('document_id')]
        if not doc_ids:
            return {"query": q, "results": []}

        db_docs = (
            db.query(models.Document)
            .filter(models.Document.id.in_(doc_ids), models.Document.archived == False)
            .all()
        )
        # Preserve OpenSearch score order
        id_order = {did: i for i, did in enumerate(doc_ids)}
        db_docs.sort(key=lambda d: id_order.get(d.id, 999))

        # Merge OS content/summary into DB result
        os_map = {r.get('document_id'): r for r in os_results}
        results = []
        for doc in db_docs:
            os_doc = os_map.get(doc.id, {})
            results.append({
                "document_id": doc.id,
                "filename": doc.filename,
                "content": os_doc.get("content", ""),
                "summary": doc.summary or os_doc.get("summary", ""),
                "extracted_data": doc.extracted_data,
                "customer_id": doc.customer_id,
                "document_class": doc.document_class,
                "version": doc.version,
                "status": doc.status,
                "expires_at": doc.expires_at.isoformat() if doc.expires_at else None,
                "archived": doc.archived,
            })
        return {"query": q, "results": results}
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))

import csv

@app.get("/audit/export")
async def export_audit_logs(db: Session = Depends(get_db), current_admin: models.User = Depends(auth.get_current_admin)):
    logs = db.query(models.AuditLog).order_by(models.AuditLog.timestamp.desc()).all()
    
    output = io.StringIO()
    output.write('\ufeff') # UTF-8 BOM for Excel Thai support
    writer = csv.writer(output)
    writer.writerow(["ID", "Document ID", "Action", "Actor", "Timestamp", "Details"])
    
    for log in logs:
        writer.writerow([
            log.id,
            log.document_id,
            log.action,
            log.actor,
            log.timestamp.isoformat(),
            log.details or ""
        ])
        
    output.seek(0)
    
    response = StreamingResponse(iter([output.getvalue()]), media_type="text/csv")
    response.headers["Content-Disposition"] = "attachment; filename=audit_export.csv"
    return response

@app.get("/documents/{document_id}/audit", response_model=list[schemas.AuditLogResponse])
async def get_document_audit_trail(document_id: int, db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    logs = audit.get_audit_trail(db, document_id)
    return logs or []

@app.post("/documents/{document_id}/status")
async def update_document_status(
    document_id: int,
    status: str = Form(...),
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(auth.get_current_admin),
):
    valid_statuses = ["approved", "rejected", "archived"]
    if status.lower() not in valid_statuses:
        raise HTTPException(status_code=400, detail=f"Invalid status. Must be one of: {valid_statuses}")
        
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    old_status = doc.status
    doc.status = status.lower()
    db.commit()
    
    audit.log_event(
        db,
        doc.id,
        "STATUS_CHANGED",
        current_admin.username,
        f"Changed status from '{old_status}' to '{doc.status}'",
    )
    return {"message": f"Document status updated to {doc.status}"}

@app.get("/documents/{document_id}/download")
async def download_document(
    document_id: int,
    db: Session = Depends(get_db),
    _current_user: models.User = Depends(auth.get_current_user),
):
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    try:
        data = storage.get_file_stream_from_minio(doc.storage_path)
        def iterfile():
            try:
                for chunk in data.stream(32 * 1024):
                    yield chunk
            finally:
                data.release_conn()

        # Sanitize filename for header
        safe_filename = doc.filename.encode('ascii', 'ignore').decode('ascii')
        if not safe_filename:
            safe_filename = "downloaded_document.pdf"
            
        return StreamingResponse(
            iterfile(), 
            media_type=doc.file_type, 
            headers={"Content-Disposition": f'attachment; filename="{safe_filename}"'}
        )
    except Exception as e:
         raise HTTPException(status_code=500, detail=str(e))

@app.get("/dashboard/stats", response_model=schemas.DashboardStatsResponse)
async def get_dashboard_stats(db: Session = Depends(get_db), current_user: models.User = Depends(auth.get_current_user)):
    try:
        from sqlalchemy import func
        # Sum all docs in Postgres
        total_docs = db.query(models.Document).count()
        # Get storage size and convert to MB
        total_size_bytes = storage.get_total_storage_size()
        total_size_mb = total_size_bytes / (1024 * 1024)
        
        # Get class distribution for Pie Chart
        class_counts = db.query(models.Document.document_class, func.count(models.Document.id)).group_by(models.Document.document_class).all()
        distribution = {cls if cls else "Unclassified": count for cls, count in class_counts}
        
        # Get recent activity
        recent_logs = db.query(models.AuditLog).order_by(models.AuditLog.timestamp.desc()).limit(5).all()
        
        return schemas.DashboardStatsResponse(
            total_documents=total_docs,
            total_storage_mb=round(total_size_mb, 2),
            class_distribution=distribution,
            recent_activity=recent_logs
        )
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to fetch stats: {str(e)}")

@app.delete("/documents/{document_id}")
async def delete_document(document_id: int, current_admin: models.User = Depends(auth.get_current_admin), db: Session = Depends(get_db)):
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    try:
        # Delete from MinIO
        storage.delete_file(doc.storage_path)
        # Delete from OpenSearch
        search.delete_document_from_index(document_id)
        # Delete from AuditLogs
        db.query(models.AuditLog).filter(models.AuditLog.document_id == document_id).delete()
        # Delete from active Documents
        db.delete(doc)
        db.commit()
        return {"message": "Document deleted successfully"}
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))

# ── Phase 5: Document Lifecycle Endpoints ─────────────────────────────────────

@app.post("/documents/{document_id}/new-version", response_model=schemas.DocumentResponse)
async def upload_new_version(
    document_id: int,
    background_tasks: BackgroundTasks,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Upload a new version of an existing document."""
    parent = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not parent:
        raise HTTPException(status_code=404, detail="Document not found")

    # Determine root document
    root_id = parent.parent_document_id if parent.parent_document_id else parent.id

    # Get latest version number
    latest = (
        db.query(models.Document)
        .filter(
            (models.Document.id == root_id) |
            (models.Document.parent_document_id == root_id)
        )
        .order_by(models.Document.version.desc())
        .first()
    )
    next_version = (latest.version + 1) if latest else 2

    file_content = await file.read()
    try:
        storage_path = storage.upload_file(io.BytesIO(file_content), file.filename, file.content_type)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Storage error: {str(e)}")

    new_doc = models.Document(
        filename=file.filename,
        file_type=file.content_type,
        storage_path=storage_path,
        customer_id=parent.customer_id,
        status="uploaded",
        version=next_version,
        parent_document_id=root_id,
        retention_days=parent.retention_days,
        expires_at=parent.expires_at,
    )
    db.add(new_doc)
    db.commit()
    db.refresh(new_doc)
    audit.log_event(db, new_doc.id, "NEW_VERSION_UPLOADED", current_user.username, f"Version {next_version}")
    background_tasks.add_task(process_document_background, new_doc.id, file_content, file.content_type)
    return new_doc


@app.get("/documents/{document_id}/versions", response_model=list[schemas.DocumentResponse])
async def get_document_versions(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """List all versions of a document."""
    versions = lifecycle.get_document_versions(db, document_id)
    if not versions:
        raise HTTPException(status_code=404, detail="Document not found")
    return versions


@app.get("/documents/expiring", response_model=list[schemas.DocumentResponse])
async def get_expiring_documents(
    days: int = 30,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Documents expiring within the specified number of days."""
    return lifecycle.get_expiring_documents(db, within_days=days)


@app.get("/documents/archived", response_model=list[schemas.DocumentResponse])
async def get_archived_documents(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """List all archived documents."""
    return lifecycle.get_archived_documents(db)


@app.post("/documents/{document_id}/archive")
async def archive_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Manually archive a document."""
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    doc.archived = True
    doc.status = "archived"
    db.commit()
    audit.log_event(db, document_id, "DOCUMENT_ARCHIVED", current_user.username)
    return {"message": f"Document '{doc.filename}' archived successfully"}


@app.post("/documents/{document_id}/restore")
async def restore_document(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Restore an archived document."""
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    doc.archived = False
    doc.status = "indexed"
    db.commit()
    audit.log_event(db, document_id, "DOCUMENT_RESTORED", current_user.username)
    return {"message": f"Document '{doc.filename}' restored successfully"}


# ── Phase 6: Approval Workflow ────────────────────────────────────────────────

@app.post("/documents/{document_id}/submit-approval", response_model=schemas.ApprovalRequestResponse)
async def submit_for_approval(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Maker submits a document for approval."""
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
    # Check no pending approval already exists
    existing = db.query(models.ApprovalRequest).filter(
        models.ApprovalRequest.document_id == document_id,
        (
            models.ApprovalRequest.status.in_(["pending_check", "pending_approval"]) |
            models.ApprovalRequest.status.like("pending_step_%")
        )
    ).first()
    if existing:
        raise HTTPException(status_code=400, detail="Approval already in progress for this document")
    
    # Phase 8: Lookup Dynamic Workflow Rule
    doc_class_raw = (doc.document_class or "").strip()
    rule = _find_matching_rule_for_doc_class(db, doc_class_raw)
    
    if rule and rule.steps:
        # Check submitter restriction
        if rule.allowed_submitter_id and rule.allowed_submitter_id != current_user.id:
            raise HTTPException(status_code=403, detail="คุณไม่ได้รับอนุญาตให้ส่งเอกสารนี้ (กำหนดผู้เสนอเฉพาะเจาะจง)")
        if rule.allowed_submitter_role and rule.allowed_submitter_role != current_user.role:
            raise HTTPException(status_code=403, detail=f"เฉพาะบทบาท '{rule.allowed_submitter_role}' เท่านั้นที่ส่งเอกสารนี้ได้")
        # Start dynamic workflow
        approval = models.ApprovalRequest(
            document_id=document_id,
            submitted_by=current_user.username,
            workflow_rule_id=rule.id,
            current_step_order=1,
            status="pending_step_1"
        )
        doc.status = "pending_step_1"
    else:
        # Fallback to default Maker-Checker-Approver
        approval = models.ApprovalRequest(
            document_id=document_id,
            submitted_by=current_user.username,
            status="pending_check"
        )
        doc.status = "pending_check"
        
    db.add(approval)
    db.commit()
    db.refresh(approval)
    audit.log_event(db, document_id, "APPROVAL_SUBMITTED", current_user.username)
    return approval


@app.get("/approvals/pending", response_model=list[schemas.ApprovalRequestResponse])
async def get_pending_approvals(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Return pending approvals based on role and assignments."""
    if current_user.role == "admin":
        # Admins see everything pending
        return db.query(models.ApprovalRequest).filter(
            models.ApprovalRequest.status.like("pending_%")
        ).order_by(models.ApprovalRequest.created_at.desc()).all()
    
    # Staff see:
    # 1. Legacy pending_check
    # 2. Dynamic steps where they are assigned or their role matches
    results = db.query(models.ApprovalRequest).filter(
        (models.ApprovalRequest.status == "pending_check") |
        (models.ApprovalRequest.status.like("pending_step_%"))
    ).all()
    
    filtered = []
    for app in results:
        # Maker-checker separation: submitter should not act on own request.
        if app.submitted_by == current_user.username:
            continue

        if app.status == "pending_check":
            filtered.append(app)
        elif app.workflow_rule_id:
            # Check if this user can act on the current step
            rule = db.query(models.WorkflowRule).filter(models.WorkflowRule.id == app.workflow_rule_id).first()
            if rule:
                step = next((s for s in rule.steps if s.step_order == app.current_step_order), None)
                if step:
                    match_user = step.assigned_user_id == current_user.id
                    match_role = step.required_role == current_user.role
                    if match_user or match_role:
                        filtered.append(app)
    
    return filtered


@app.get("/approvals/history", response_model=list[schemas.ApprovalRequestResponse])
async def get_approval_history(
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Return full approval history."""
    return db.query(models.ApprovalRequest).order_by(
        models.ApprovalRequest.created_at.desc()
    ).limit(100).all()


@app.get("/documents/{document_id}/approval", response_model=schemas.ApprovalRequestResponse)
async def get_document_approval(
    document_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Get latest approval request for a document."""
    approval = db.query(models.ApprovalRequest).filter(
        models.ApprovalRequest.document_id == document_id
    ).order_by(models.ApprovalRequest.created_at.desc()).first()
    if not approval:
        raise HTTPException(status_code=404, detail="No approval request found")
    return approval


@app.post("/approvals/{approval_id}/action", response_model=schemas.ApprovalRequestResponse)
async def approval_step_action(
    approval_id: int,
    body: schemas.ApprovalActionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Unified endpoint for any approval step (Legacy or Dynamic)."""
    approval = db.query(models.ApprovalRequest).filter(models.ApprovalRequest.id == approval_id).first()
    if not approval:
        raise HTTPException(status_code=404, detail="Approval not found")

    # Strong guard on API layer: submitter cannot approve/reject their own request.
    if approval.submitted_by == current_user.username:
        raise HTTPException(
            status_code=403,
            detail="Submitter cannot approve/reject their own document.",
        )
    
    # Auth Check
    is_authorized = False
    if current_user.role == "admin":
        is_authorized = True
    elif approval.status == "pending_check":
        is_authorized = True # Any staff can check by default
    elif approval.workflow_rule_id:
        rule = db.query(models.WorkflowRule).filter(models.WorkflowRule.id == approval.workflow_rule_id).first()
        if rule:
            step = next((s for s in rule.steps if s.step_order == approval.current_step_order), None)
            if step:
                if step.assigned_user_id == current_user.id or step.required_role == current_user.role:
                    is_authorized = True
                    
    if not is_authorized:
        raise HTTPException(status_code=403, detail="Not authorized for this approval step")

    # Record the result
    result = models.ApprovalStepResult(
        approval_id=approval.id,
        step_order=approval.current_step_order if approval.workflow_rule_id else (1 if approval.status == "pending_check" else 2),
        actor_username=current_user.username,
        decision=body.decision,
        comment=body.comment
    )
    db.add(result)

    doc = db.query(models.Document).filter(models.Document.id == approval.document_id).first()
    
    if body.decision == "reject":
        approval.status = "rejected"
        if doc: doc.status = "rejected"
        audit.log_event(db, approval.document_id, "STEP_REJECTED", current_user.username, body.comment)
    else:
        # Decision is "approve"
        if approval.workflow_rule_id:
            # Dynamic Step Logic
            rule = db.query(models.WorkflowRule).filter(models.WorkflowRule.id == approval.workflow_rule_id).first()
            next_step = next((s for s in rule.steps if s.step_order == approval.current_step_order + 1), None)
            if next_step:
                approval.current_step_order += 1
                approval.status = f"pending_step_{approval.current_step_order}"
                if doc: doc.status = approval.status
                audit.log_event(db, approval.document_id, f"STEP_{approval.current_step_order-1}_APPROVED", current_user.username)
            else:
                # No more steps -> Final Approve
                approval.status = "approved"
                if doc: doc.status = "approved"
                audit.log_event(db, approval.document_id, "WORKFLOW_FINAL_APPROVED", current_user.username)
        else:
            # Legacy Logic
            if approval.status == "pending_check":
                # Backward-compatible safety: if a matching dynamic rule exists with only one step,
                # complete approval immediately to avoid unnecessary admin final approval.
                matching_rule = _find_matching_rule_for_doc_class(db, doc.document_class if doc else "")
                if matching_rule and len(matching_rule.steps) == 1:
                    approval.status = "approved"
                    if doc:
                        doc.status = "approved"
                    audit.log_event(db, approval.document_id, "WORKFLOW_FINAL_APPROVED", current_user.username)
                else:
                    approval.status = "pending_approval"
                    if doc:
                        doc.status = "pending_approval"
                    audit.log_event(db, approval.document_id, "CHECKER_APPROVED", current_user.username, body.comment)
            else:
                approval.status = "approved"
                if doc: doc.status = "approved"
                audit.log_event(db, approval.document_id, "APPROVER_APPROVED", current_user.username, body.comment)

    db.commit()
    db.refresh(approval)
    return approval

@app.post("/approvals/{approval_id}/check", response_model=schemas.ApprovalRequestResponse)
async def checker_decision_router(
    approval_id: int,
    body: schemas.ApprovalActionRequest,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(auth.get_current_user)
):
    """Old endpoint refactored to use unified action."""
    return await approval_step_action(approval_id, body, db, current_user)

@app.post("/approvals/{approval_id}/approve", response_model=schemas.ApprovalRequestResponse)
async def approver_decision_router(
    approval_id: int,
    body: schemas.ApprovalActionRequest,
    db: Session = Depends(get_db),
    current_admin: models.User = Depends(auth.get_current_admin)
):
    """Old endpoint refactored to use unified action."""
    return await approval_step_action(approval_id, body, db, current_admin)

# Phase 8: Workflow Management Endpoints
@app.get("/admin/workflows/", response_model=List[schemas.WorkflowRuleResponse])
async def list_workflows(db: Session = Depends(get_db), current_admin: models.User = Depends(auth.get_current_admin)):
    return db.query(models.WorkflowRule).all()

@app.post("/admin/workflows/", response_model=schemas.WorkflowRuleResponse)
async def create_or_update_workflow(rule: schemas.WorkflowRuleCreate, db: Session = Depends(get_db), current_admin: models.User = Depends(auth.get_current_admin)):
    # Check if rule for this class already exists
    existing = db.query(models.WorkflowRule).filter(models.WorkflowRule.document_class == rule.document_class).first()
    if existing:
        # Update existing (Delete old steps first for simplicity)
        existing.name = rule.name
        existing.is_active = rule.is_active
        existing.apply_as_default = rule.apply_as_default
        db.query(models.WorkflowStepConfig).filter(models.WorkflowStepConfig.rule_id == existing.id).delete()
        new_rule = existing
    else:
        new_rule = models.WorkflowRule(
            name=rule.name,
            document_class=rule.document_class,
            is_active=rule.is_active,
            apply_as_default=rule.apply_as_default,
        )
        db.add(new_rule)
        db.flush() # Get id
    
    for s in rule.steps:
        step = models.WorkflowStepConfig(
            rule_id=new_rule.id,
            step_order=s.step_order,
            label=s.label,
            required_role=s.required_role,
            assigned_user_id=s.assigned_user_id
        )
        db.add(step)
    
    # Save submitter restriction
    new_rule.allowed_submitter_id = rule.allowed_submitter_id
    new_rule.allowed_submitter_role = rule.allowed_submitter_role

    # Keep only one default rule at a time (latest saved wins).
    if new_rule.apply_as_default:
        db.query(models.WorkflowRule).filter(
            models.WorkflowRule.id != new_rule.id,
            models.WorkflowRule.apply_as_default == True
        ).update({models.WorkflowRule.apply_as_default: False}, synchronize_session=False)
    
    db.commit()
    db.refresh(new_rule)
    return new_rule

@app.delete("/admin/workflows/{rule_id}")
async def delete_workflow(rule_id: int, db: Session = Depends(get_db), current_admin: models.User = Depends(auth.get_current_admin)):
    rule = db.query(models.WorkflowRule).filter(models.WorkflowRule.id == rule_id).first()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    db.delete(rule)
    db.commit()
    return {"message": "Workflow rule deleted"}
