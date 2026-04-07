"""
test_upload.py — Tests for document upload endpoint.
Covers: POST /upload/
Mocks: MinIO storage, AI service, OCR, OpenSearch indexing (external services)
"""
import pytest
from unittest.mock import patch, MagicMock
import io


# ── Helpers ──────────────────────────────────────────────────────────────────
def make_png():
    """Return minimal valid 1x1 PNG bytes."""
    return (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
        b"\x00\x11\x00\x01\x9a`\x0e\x1b\x00\x00\x00\x00IEND\xaeB`\x82"
    )

def upload(client, headers, filename="test.png", content=None):
    """Helper to call /upload/ endpoint."""
    data = content or make_png()
    return client.post(
        "/upload/",
        files={"file": (filename, io.BytesIO(data), "image/png")},
        headers=headers,
    )

# ── Patches to avoid calling real external services ──────────────────────────
EXTERNAL_PATCHES = [
    patch("storage.upload_file", return_value="minio/test.png"),
    patch("workflow.process_document_workflow"),
]


class TestUploadDocument:
    def test_upload_png_authenticated_success(self, client, admin_headers):
        """Authenticated user can upload a PNG file → 200 OK."""
        with patch("storage.upload_file", return_value="minio/test.png"), \
             patch("workflow.process_document_workflow"):
            res = upload(client, admin_headers)
        assert res.status_code == 200
        data = res.json()
        assert "id" in data
        assert data["filename"] == "test.png"
        assert data["status"] == "uploaded"

    def test_upload_staff_can_upload(self, client, staff_headers):
        """Staff role can also upload documents."""
        with patch("storage.upload_file", return_value="minio/test2.png"), \
             patch("workflow.process_document_workflow"):
            res = upload(client, staff_headers, filename="staff_doc.png")
        assert res.status_code == 200

    def test_upload_without_auth_rejected(self, client):
        """Unauthenticated upload returns 401."""
        res = upload(client, headers={})
        assert res.status_code == 401

    def test_upload_with_customer_id(self, client, admin_headers):
        """Upload with customer_id stores it in the database."""
        with patch("storage.upload_file", return_value="minio/cust.png"), \
             patch("workflow.process_document_workflow"):
            res = client.post(
                "/upload/",
                files={"file": ("cust.png", io.BytesIO(make_png()), "image/png")},
                data={"customer_id": "CUST-99999"},
                headers=admin_headers,
            )
        assert res.status_code == 200
        assert res.json()["customer_id"] == "CUST-99999"

    def test_upload_pdf_format_accepted(self, client, admin_headers):
        """PDF MIME type is accepted by the endpoint."""
        with patch("storage.upload_file", return_value="minio/doc.pdf"), \
             patch("workflow.process_document_workflow"):
            res = client.post(
                "/upload/",
                files={"file": ("report.pdf", io.BytesIO(b"%PDF-1.4 fake content"), "application/pdf")},
                headers=admin_headers,
            )
        # Endpoint validates file presence, not MIME deeply — 200 expected
        assert res.status_code == 200
        assert res.json()["file_type"] == "pdf"

    def test_upload_without_file_returns_error(self, client, admin_headers):
        """POST /upload/ without a file returns 422 validation error."""
        res = client.post("/upload/", headers=admin_headers)
        assert res.status_code == 422

    def test_upload_response_has_required_fields(self, client, admin_headers):
        """Upload response contains all DocumentResponse schema fields."""
        with patch("storage.upload_file", return_value="minio/x.png"), \
             patch("workflow.process_document_workflow"):
            res = upload(client, admin_headers, filename="schema_test.png")
        data = res.json()
        for field in ["id", "filename", "file_type", "storage_path", "upload_date", "status"]:
            assert field in data, f"Missing field: {field}"
