from sqlalchemy.orm import Session
import models

def log_event(db: Session, document_id: int, action: str, actor: str = "System", details: str = None):
    """
    Helper function to record a single audit event in the database.
    """
    audit_entry = models.AuditLog(
        document_id=document_id,
        action=action,
        actor=actor,
        details=details
    )
    db.add(audit_entry)
    db.commit()
    db.refresh(audit_entry)
    return audit_entry

def get_audit_trail(db: Session, document_id: int):
    """
    Returns the chronological audit trail for a specific document.
    """
    return db.query(models.AuditLog).filter(models.AuditLog.document_id == document_id).order_by(models.AuditLog.timestamp.asc()).all()
