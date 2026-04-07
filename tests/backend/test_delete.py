"""
test_delete.py — Tests for document deletion endpoint (Admin only).
Covers: DELETE /documents/{document_id}
"""
import pytest
from unittest.mock import patch
import models


def seed_doc(db, filename="to_delete.png", path="minio/to_delete.png"):
    """Insert a Document row directly so we can test deletion."""
    doc = models.Document(
        filename=filename,
        file_type="png",
        storage_path=path,
        status="indexed",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc.id


class TestDeleteDocument:
    def test_admin_can_delete_document(self, client, admin_headers, db):
        """Admin can delete a document → 200 OK."""
        doc_id = seed_doc(db)

        with patch("storage.delete_file"), \
             patch("search.delete_document_from_index"):
            res = client.delete(f"/documents/{doc_id}", headers=admin_headers)
        assert res.status_code == 200
        assert "deleted" in res.json().get("message", "").lower()

    def test_staff_cannot_delete_document(self, client, staff_headers):
        """Staff role cannot delete documents → 403 Forbidden."""
        with patch("storage.delete_file"), \
             patch("search.delete_document_from_index"):
            res = client.delete("/documents/9999", headers=staff_headers)
        assert res.status_code == 403

    def test_delete_without_auth(self, client):
        """Unauthenticated delete returns 401."""
        res = client.delete("/documents/1")
        assert res.status_code == 401

    def test_delete_nonexistent_document(self, client, admin_headers):
        """Deleting an ID that does not exist returns 404."""
        with patch("storage.delete_file"), \
             patch("search.delete_document_from_index"):
            res = client.delete("/documents/99999999", headers=admin_headers)
        assert res.status_code == 404

    def test_delete_calls_minio_and_opensearch(self, client, admin_headers, db):
        """Confirm deletion removes file from MinIO AND OpenSearch index."""
        doc_id = seed_doc(db, filename="cascade_delete.png")

        with patch("storage.delete_file") as mock_minio, \
             patch("search.delete_document_from_index") as mock_os:
            client.delete(f"/documents/{doc_id}", headers=admin_headers)
            mock_minio.assert_called_once()
            mock_os.assert_called_once()
