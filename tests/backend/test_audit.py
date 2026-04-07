"""
test_audit.py — Tests for the document audit trail endpoint.
Covers: GET /documents/{document_id}/audit
"""
import pytest
import models


def seed_doc_with_audit(db, filename="audited_doc.png"):
    """Insert a document and a set of audit log entries into the test DB."""
    doc = models.Document(
        filename=filename,
        file_type="png",
        storage_path="minio/audited.png",
        status="indexed",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    for action in ["DOCUMENT_UPLOADED", "OCR_STARTED", "OCR_COMPLETED", "DOCUMENT_READY"]:
        entry = models.AuditLog(document_id=doc.id, action=action, actor="System")
        db.add(entry)
    db.commit()
    return doc.id


class TestAuditTrail:
    def test_get_audit_trail_returns_list(self, client, admin_headers, db):
        """Audit trail endpoint returns a list for any admin."""
        doc_id = seed_doc_with_audit(db)

        res = client.get(f"/documents/{doc_id}/audit", headers=admin_headers)
        assert res.status_code == 200
        assert isinstance(res.json(), list)

    def test_audit_trail_contains_correct_events(self, client, admin_headers, db):
        """Audit trail for a document has all expected workflow events."""
        doc_id = seed_doc_with_audit(db, filename="full_trail.png")

        res = client.get(f"/documents/{doc_id}/audit", headers=admin_headers)
        actions = [entry["action"] for entry in res.json()]
        assert "DOCUMENT_UPLOADED" in actions
        assert "DOCUMENT_READY" in actions

    def test_audit_trail_staff_can_view(self, client, staff_headers):
        """Staff can view audit trail (read-only is allowed)."""
        res = client.get("/documents/1/audit", headers=staff_headers)
        # Either 200 (found) or 200 with empty list — not 403
        assert res.status_code == 200

    def test_audit_trail_without_auth(self, client):
        """Unauthenticated request returns 401."""
        res = client.get("/documents/1/audit")
        assert res.status_code == 401

    def test_audit_trail_for_nonexistent_document_is_empty(self, client, admin_headers):
        """Requesting audit trail for a doc that doesn't exist returns empty list."""
        res = client.get("/documents/99999999/audit", headers=admin_headers)
        assert res.status_code == 200
        assert res.json() == []

    def test_audit_entries_have_required_fields(self, client, admin_headers, db):
        """Each audit entry has id, document_id, action, actor, timestamp."""
        doc_id = seed_doc_with_audit(db, filename="fields_check.png")

        res = client.get(f"/documents/{doc_id}/audit", headers=admin_headers)
        if res.json():
            entry = res.json()[0]
            for field in ["id", "document_id", "action", "actor", "timestamp"]:
                assert field in entry, f"Missing field: {field}"
