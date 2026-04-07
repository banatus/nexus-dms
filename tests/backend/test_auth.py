"""
test_auth.py — Tests for authentication and user management endpoints.
Covers: POST /token, GET /users/me, POST /users/, GET /users/
"""
import pytest


class TestLogin:
    def test_login_admin_success(self, client, admin_user):
        """Admin can login with correct credentials."""
        res = client.post("/token", data={"username": "admin", "password": "admin123"})
        assert res.status_code == 200
        data = res.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"

    def test_login_wrong_password(self, client):
        """Login with wrong password returns 401."""
        res = client.post("/token", data={"username": "admin", "password": "wrongpass"})
        assert res.status_code == 401

    def test_login_nonexistent_user(self, client):
        """Login with unknown user returns 401."""
        res = client.post("/token", data={"username": "ghost", "password": "ghost123"})
        assert res.status_code == 401

    def test_login_empty_credentials(self, client):
        """Login with empty fields returns 422 (validation error)."""
        res = client.post("/token", data={})
        assert res.status_code == 422


class TestGetCurrentUser:
    def test_get_me_as_admin(self, client, admin_headers):
        """Admin can get their own profile."""
        res = client.get("/users/me", headers=admin_headers)
        assert res.status_code == 200
        data = res.json()
        assert data["username"] == "admin"
        assert data["role"] == "admin"

    def test_get_me_as_staff(self, client, staff_headers):
        """Staff can get their own profile."""
        res = client.get("/users/me", headers=staff_headers)
        assert res.status_code == 200
        assert res.json()["role"] == "staff"

    def test_get_me_without_token(self, client):
        """Unauthenticated request returns 401."""
        res = client.get("/users/me")
        assert res.status_code == 401

    def test_get_me_with_invalid_token(self, client):
        """Invalid Bearer token returns 401."""
        res = client.get("/users/me", headers={"Authorization": "Bearer invalid.token.here"})
        assert res.status_code == 401


class TestCreateUser:
    def test_admin_can_create_staff(self, client, admin_headers):
        """Admin can create new staff accounts."""
        res = client.post(
            "/users/",
            json={"username": "new_staff_01", "password": "pass123", "role": "staff"},
            headers=admin_headers,
        )
        assert res.status_code == 200
        assert res.json()["role"] == "staff"

    def test_admin_can_create_admin(self, client, admin_headers):
        """Admin can create another admin account."""
        res = client.post(
            "/users/",
            json={"username": "new_admin_01", "password": "adminpass", "role": "admin"},
            headers=admin_headers,
        )
        assert res.status_code == 200
        assert res.json()["role"] == "admin"

    def test_staff_cannot_create_user(self, client, staff_headers):
        """Staff role cannot create users (403 Forbidden)."""
        res = client.post(
            "/users/",
            json={"username": "hacker", "password": "hack123", "role": "admin"},
            headers=staff_headers,
        )
        assert res.status_code == 403

    def test_duplicate_username_rejected(self, client, admin_headers):
        """Creating a user with an existing username returns 400."""
        client.post(
            "/users/",
            json={"username": "dup_user", "password": "pass", "role": "staff"},
            headers=admin_headers,
        )
        res = client.post(
            "/users/",
            json={"username": "dup_user", "password": "pass2", "role": "staff"},
            headers=admin_headers,
        )
        assert res.status_code == 400


class TestListUsers:
    def test_admin_can_list_users(self, client, admin_headers):
        """Admin can list all users."""
        res = client.get("/users/", headers=admin_headers)
        assert res.status_code == 200
        assert isinstance(res.json(), list)
        assert len(res.json()) > 0

    def test_staff_cannot_list_users(self, client, staff_headers):
        """Staff cannot list all users (403 Forbidden)."""
        res = client.get("/users/", headers=staff_headers)
        assert res.status_code == 403

    def test_unauthenticated_cannot_list_users(self, client):
        """Unauthenticated cannot list users (401)."""
        res = client.get("/users/")
        assert res.status_code == 401
