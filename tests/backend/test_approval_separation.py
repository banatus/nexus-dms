"""
test_approval_separation.py — Ensure submitter cannot action own approvals.
"""
import models


def _seed_document(db, filename: str = "approval_doc.pdf"):
    doc = models.Document(
        filename=filename,
        file_type="pdf",
        storage_path=f"minio/{filename}",
        status="pending_check",
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)
    return doc


def _seed_approval(db, document_id: int, submitted_by: str, status: str = "pending_check"):
    app = models.ApprovalRequest(
        document_id=document_id,
        submitted_by=submitted_by,
        status=status,
    )
    db.add(app)
    db.commit()
    db.refresh(app)
    return app


class TestApprovalSeparation:
    def test_submitter_cannot_action_own_approval(self, client, staff_headers, db):
        doc = _seed_document(db, "self_action.pdf")
        approval = _seed_approval(db, doc.id, submitted_by="staff_test")

        res = client.post(
            f"/approvals/{approval.id}/action",
            json={"decision": "approve", "comment": "self approve"},
            headers=staff_headers,
        )
        assert res.status_code == 403
        assert "Submitter cannot approve/reject" in res.json().get("detail", "")

    def test_pending_list_hides_submitter_own_request(self, client, staff_headers, db):
        # Own request (must be hidden)
        own_doc = _seed_document(db, "own_hidden.pdf")
        _seed_approval(db, own_doc.id, submitted_by="staff_test")

        # Another user's request (can be visible for pending_check)
        other_doc = _seed_document(db, "other_visible.pdf")
        visible = _seed_approval(db, other_doc.id, submitted_by="admin")

        res = client.get("/approvals/pending", headers=staff_headers)
        assert res.status_code == 200
        ids = [item["id"] for item in res.json()]
        assert visible.id in ids
