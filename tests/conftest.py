"""
conftest.py — Shared fixtures for all NexusDMS unit tests.

Uses an in-memory SQLite database so tests run WITHOUT Docker or
external services (PostgreSQL / MinIO / OpenSearch).
"""
import io
import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.pool import StaticPool
from sqlalchemy.orm import sessionmaker
from unittest.mock import patch, MagicMock

# ── Make sure the backend folder is importable ───────────────────────────────
import sys, os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "backend"))

from database import Base, get_db
from main import app
import models
import auth

# ── In-memory SQLite engine (fast, no Docker needed) ────────────────────────
TEST_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(
    TEST_DATABASE_URL, 
    connect_args={"check_same_thread": False},
    poolclass=StaticPool
)
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# ── Override DB dependency ───────────────────────────────────────────────────
def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()

app.dependency_overrides[get_db] = override_get_db

# ── Create tables once per session ──────────────────────────────────────────
@pytest.fixture(scope="session", autouse=True)
def setup_database():
    Base.metadata.create_all(bind=engine)
    yield
    Base.metadata.drop_all(bind=engine)

# ── Test client fixture ──────────────────────────────────────────────────────
@pytest.fixture
def client():
    with TestClient(app) as c:
        yield c

@pytest.fixture
def db():
    """Provides a database session for seeding data in tests."""
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()

# ── Seed admin user ──────────────────────────────────────────────────────────
@pytest.fixture(scope="session")
def admin_user():
    db = TestingSessionLocal()
    user = db.query(models.User).filter(models.User.username == "admin").first()
    if not user:
        hashed = auth.get_password_hash("admin123")
        user = models.User(username="admin", hashed_password=hashed, role="admin")
        db.add(user)
        db.commit()
        db.refresh(user)
    db.close()
    return user

@pytest.fixture(scope="session")
def staff_user():
    db = TestingSessionLocal()
    user = db.query(models.User).filter(models.User.username == "staff_test").first()
    if not user:
        hashed = auth.get_password_hash("staff123")
        user = models.User(username="staff_test", hashed_password=hashed, role="staff")
        db.add(user)
        db.commit()
        db.refresh(user)
    db.close()
    return user

# ── JWT token helpers ────────────────────────────────────────────────────────
@pytest.fixture(scope="session")
def admin_token(admin_user):
    return auth.create_access_token(data={"sub": admin_user.username})

@pytest.fixture(scope="session")
def staff_token(staff_user):
    return auth.create_access_token(data={"sub": staff_user.username})

@pytest.fixture
def admin_headers(admin_token):
    return {"Authorization": f"Bearer {admin_token}"}

@pytest.fixture
def staff_headers(staff_token):
    return {"Authorization": f"Bearer {staff_token}"}

# ── Small dummy PNG file for upload tests ───────────────────────────────────
@pytest.fixture
def sample_image_bytes():
    """1x1 white PNG — smallest valid image file."""
    png = (
        b"\x89PNG\r\n\x1a\n\x00\x00\x00\rIHDR\x00\x00\x00\x01\x00\x00\x00\x01"
        b"\x08\x02\x00\x00\x00\x90wS\xde\x00\x00\x00\x0cIDATx\x9cc\xf8\x0f\x00"
        b"\x00\x11\x00\x01\x9a`\x0e\x1b\x00\x00\x00\x00IEND\xaeB`\x82"
    )
    return png
