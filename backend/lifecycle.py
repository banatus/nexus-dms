"""
lifecycle.py — Document Lifecycle Management helpers.
Handles versioning queries, expiry checks, and archiving logic.
"""
import datetime
from sqlalchemy.orm import Session
import models


def get_document_versions(db: Session, document_id: int) -> list:
    """
    Return all versions of a document (original + all uploaded new versions).
    Accepts either the original doc ID or any version's ID.
    """
    # Find the root document
    doc = db.query(models.Document).filter(models.Document.id == document_id).first()
    if not doc:
        return []

    # Determine root_id
    root_id = doc.parent_document_id if doc.parent_document_id else doc.id

    # Get root + all children ordered by version
    versions = (
        db.query(models.Document)
        .filter(
            (models.Document.id == root_id) |
            (models.Document.parent_document_id == root_id)
        )
        .order_by(models.Document.version)
        .all()
    )
    return versions


def get_expiring_documents(db: Session, within_days: int = 30) -> list:
    """Return documents expiring within `within_days` days that are not archived."""
    now = datetime.datetime.utcnow()
    deadline = now + datetime.timedelta(days=within_days)
    return (
        db.query(models.Document)
        .filter(
            models.Document.expires_at != None,
            models.Document.expires_at <= deadline,
            models.Document.archived == False,
        )
        .order_by(models.Document.expires_at)
        .all()
    )


def get_archived_documents(db: Session) -> list:
    """Return all archived documents."""
    return (
        db.query(models.Document)
        .filter(models.Document.archived == True)
        .order_by(models.Document.upload_date.desc())
        .all()
    )


def archive_expired_documents(db: Session) -> int:
    """
    Auto-archive documents past their expiry date.
    Returns the number of documents archived.
    """
    now = datetime.datetime.utcnow()
    expired = (
        db.query(models.Document)
        .filter(
            models.Document.expires_at != None,
            models.Document.expires_at < now,
            models.Document.archived == False,
        )
        .all()
    )
    count = 0
    for doc in expired:
        doc.archived = True
        doc.status = "archived"
        count += 1
    if count:
        db.commit()
    return count
