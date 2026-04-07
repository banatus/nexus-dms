"""
test_dashboard.py — Tests for the admin dashboard stats endpoint.
Covers: GET /dashboard/stats
"""
import pytest
from unittest.mock import patch


MOCK_MINIO_OBJECTS = [
    type("Obj", (), {"size": 1024 * 1024})(),   # 1 MB
    type("Obj", (), {"size": 512 * 1024})(),     # 0.5 MB
]


class TestDashboardStats:
    def test_dashboard_returns_200_for_admin(self, client, admin_headers):
        """Admin can fetch dashboard stats."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=admin_headers)
        assert res.status_code == 200

    def test_dashboard_returns_200_for_staff(self, client, staff_headers):
        """Staff can also view the dashboard (read-only)."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=staff_headers)
        assert res.status_code == 200

    def test_dashboard_without_auth(self, client):
        """Unauthenticated request returns 401."""
        res = client.get("/dashboard/stats")
        assert res.status_code == 401

    def test_dashboard_has_required_fields(self, client, admin_headers):
        """Dashboard response contains total_documents, total_storage_mb, class_distribution, recent_activity."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=admin_headers)
        data = res.json()
        assert "total_documents" in data
        assert "total_storage_mb" in data
        assert "class_distribution" in data
        assert "recent_activity" in data

    def test_dashboard_total_documents_is_int(self, client, admin_headers):
        """total_documents field must be an integer."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=admin_headers)
        assert isinstance(res.json()["total_documents"], int)

    def test_dashboard_storage_is_float(self, client, admin_headers):
        """total_storage_mb field must be a number."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=admin_headers)
        assert isinstance(res.json()["total_storage_mb"], (int, float))

    def test_dashboard_class_distribution_is_dict(self, client, admin_headers):
        """class_distribution must be a dict for Chart.js rendering."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=admin_headers)
        assert isinstance(res.json()["class_distribution"], dict)

    def test_dashboard_recent_activity_is_list(self, client, admin_headers):
        """recent_activity must be a list of audit log events."""
        with patch("storage.list_objects", return_value=MOCK_MINIO_OBJECTS):
            res = client.get("/dashboard/stats", headers=admin_headers)
        assert isinstance(res.json()["recent_activity"], list)
