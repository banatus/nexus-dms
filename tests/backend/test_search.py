"""
test_search.py — Tests for document search endpoint.
Covers: GET /search/?q=
"""
import pytest
from unittest.mock import patch


MOCK_SEARCH_RESULTS = {
    "results": [
        {
            "document_id": 1,
            "filename": "kyc_form.pdf",
            "content": "This is a KYC form for customer John Doe",
            "customer_id": "CUST-001",
            "document_class": "KYC Form",
            "summary": "KYC form for John Doe, submitted 2024",
        }
    ]
}

EMPTY_RESULTS = {"results": []}


class TestSearch:
    def test_search_with_valid_query(self, client, admin_headers):
        """Search with a valid query returns results list."""
        with patch("search.search_documents", return_value=MOCK_SEARCH_RESULTS["results"]):
            res = client.get("/search/?q=KYC", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()
        assert "results" in data

    def test_search_without_auth(self, client):
        """Search without auth token returns 401."""
        res = client.get("/search/?q=KYC")
        assert res.status_code == 401

    def test_search_empty_query_returns_results_or_empty(self, client, admin_headers):
        """Search with empty q param does not crash the server."""
        with patch("search.search_documents", return_value=[]):
            res = client.get("/search/?q=", headers=admin_headers)
        assert res.status_code in [200, 422]  # either empty results or validation error

    def test_search_thai_keyword(self, client, admin_headers):
        """Search supports Thai language keywords."""
        with patch("search.search_documents", return_value=MOCK_SEARCH_RESULTS["results"]):
            res = client.get("/search/?q=เอกสาร", headers=admin_headers)
        assert res.status_code == 200

    def test_search_no_results(self, client, admin_headers):
        """Search with no matching docs returns empty results list."""
        with patch("search.search_documents", return_value=[]):
            res = client.get("/search/?q=xyzzzz_not_found", headers=admin_headers)
        assert res.status_code == 200
        assert res.json()["results"] == []

    def test_search_results_have_expected_fields(self, client, admin_headers):
        """Each result contains required fields for the frontend."""
        with patch("search.search_documents", return_value=MOCK_SEARCH_RESULTS["results"]):
            res = client.get("/search/?q=KYC", headers=admin_headers)
        if res.json()["results"]:
            result = res.json()["results"][0]
            for field in ["document_id", "filename", "content"]:
                assert field in result, f"Missing field: {field}"

    def test_search_staff_can_search(self, client, staff_headers):
        """Staff role can also use the search endpoint."""
        with patch("search.search_documents", return_value=[]):
            res = client.get("/search/?q=test", headers=staff_headers)
        assert res.status_code == 200
