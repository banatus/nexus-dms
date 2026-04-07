from sqlalchemy.orm import Session
import models
import ocr
import ai_service
import search
import audit

def process_document_workflow(db: Session, db_document_id: int, file_bytes: bytes, content_type: str):
    """
    Orchestrates the lifecycle of a document in Phase 3. 
    Logs every state transition for the Audit Trail.
    """
    doc = db.query(models.Document).filter(models.Document.id == db_document_id).first()
    if not doc:
        return

    try:
        # State: OCR
        doc.status = "processing_ocr"
        db.commit()
        audit.log_event(db, doc.id, "OCR_STARTED", "WorkflowSystem", f"Starting OCR analysis on {doc.filename}")
        
        extracted_text = ocr.run_ocr(file_bytes, content_type)
        char_count = len(extracted_text)
        audit.log_event(db, doc.id, "OCR_COMPLETED", "WorkflowSystem", f"Successfully extracted {char_count} characters.")
        
        # State: AI
        doc.status = "analyzing_ai"
        db.commit()
        audit.log_event(
            db,
            doc.id,
            "AI_ANALYSIS_STARTED",
            "WorkflowSystem",
            f"Sending to {ai_service.ai_provider_label()} for classification.",
        )

        ai_results = ai_service.analyze_document_text(extracted_text)
        doc.document_class = ai_results.get("document_class")
        doc.summary = ai_results.get("summary")
        doc.extracted_data = ai_results.get("extracted_data")
        db.commit()
        
        audit.log_event(db, doc.id, "AI_ANALYSIS_COMPLETED", "WorkflowSystem", f"Classified as: {doc.document_class}")
        
        # State: Indexing
        doc.status = "indexing"
        db.commit()
        audit.log_event(db, doc.id, "INDEXING_STARTED", "WorkflowSystem", "Adding document to OpenSearch.")
        
        search.index_document(
            document_id=doc.id,
            filename=doc.filename,
            customer_id=doc.customer_id,
            text_content=extracted_text,
            document_class=doc.document_class,
            summary=doc.summary
        )
        
        doc.status = "indexed"
        db.commit()
        audit.log_event(db, doc.id, "DOCUMENT_READY", "WorkflowSystem", "Document is indexed and ready for search.")

    except Exception as e:
        doc.status = f"error"
        db.commit()
        audit.log_event(db, doc.id, "WORKFLOW_ERROR", "WorkflowSystem", f"Pipeline failed: {str(e)}")
