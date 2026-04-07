"""
test_document_access.py — Auth on list/download/status and logout endpoint.
"""
import pytest
from unittest.mock import patch, MagicMock
import models


def _seed_doc(db, **kwargs):
    doc = models.Document(
        filename=kwargs.get("filename", "x.pdf"),
        file_type=kwargs.get("file_type", "application/pdf"),
        storage_path=kwargs.get("storage_path", "minio/x.pdf"),
        status=kwargs.get("status", "indexed"),
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


class TestDocumentAccess:
    def test_list_documents_requires_auth(self, client):
        assert client.get("/documents/").status_code == 401

    def test_list_documents_authenticated(self, client, admin_headers, db):
        _seed_doc(db)
        res = client.get("/documents/", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()
        assert isinstance(data, list)
        assert len(data) >= 1

    def test_download_requires_auth(self, client, db):
        doc_id = _seed_doc(db).id
        assert client.get(f"/documents/{doc_id}/download").status_code == 401

    def test_download_authenticated(self, client, admin_headers, db):
        doc_id = _seed_doc(db, filename="a.pdf").id
        mock_stream = MagicMock()
        mock_stream.stream = lambda n: [b"chunk"]
        mock_stream.release_conn = MagicMock()
        with patch("storage.get_file_stream_from_minio", return_value=mock_stream):
            res = client.get(f"/documents/{doc_id}/download", headers=admin_headers)
        assert res.status_code == 200
        assert res.content == b"chunk"

    def test_status_staff_forbidden(self, client, staff_headers, db):
        doc_id = _seed_doc(db).id
        res = client.post(
            f"/documents/{doc_id}/status",
            data={"status": "archived"},
            headers=staff_headers,
        )
        assert res.status_code == 403

    def test_status_admin_ok(self, client, admin_headers, db):
        doc_id = _seed_doc(db).id
        res = client.post(
            f"/documents/{doc_id}/status",
            data={"status": "archived"},
            headers=admin_headers,
        )
        assert res.status_code == 200

    def test_logout_requires_auth(self, client):
        assert client.post("/logout").status_code == 401

    def test_logout_ok(self, client, admin_headers):
        res = client.post("/logout", headers=admin_headers)
        assert res.status_code == 200
        body = res.json()
        assert "message" in body
        assert body.get("token_revoked") is False
