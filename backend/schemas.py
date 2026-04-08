from pydantic import BaseModel
from datetime import datetime
from typing import Optional, List

class DocumentResponse(BaseModel):
    id: int
    filename: str
    file_type: str
    storage_path: str
    upload_date: datetime
    customer_id: Optional[str] = None
    document_class: Optional[str] = None
    summary: Optional[str] = None
    extracted_data: Optional[dict] = None
    status: str
    # Phase 5
    version: int = 1
    parent_document_id: Optional[int] = None
    retention_days: Optional[int] = None
    expires_at: Optional[datetime] = None
    archived: bool = False

    class Config:
        from_attributes = True

class AuditLogResponse(BaseModel):
    id: int
    document_id: int
    action: str
    actor: str
    timestamp: datetime
    details: Optional[str] = None

    class Config:
        from_attributes = True

class DashboardStatsResponse(BaseModel):
    total_documents: int
    total_storage_mb: float
    class_distribution: dict
    recent_activity: list[AuditLogResponse]

class Token(BaseModel):
    access_token: str
    token_type: str


class LogoutResponse(BaseModel):
    message: str
    token_revoked: bool = False

class UserCreate(BaseModel):
    username: str
    password: str
    role: str = "staff"

class ChangePasswordRequest(BaseModel):
    new_password: str


class UserResponse(BaseModel):
    id: int
    username: str
    role: str
    created_at: datetime

    class Config:
        from_attributes = True


# Phase 6: Approval Workflow
class ApprovalActionRequest(BaseModel):
    decision: str          # "approve" or "reject"
    comment: Optional[str] = None

class ApprovalStepResultResponse(BaseModel):
    id: int
    step_order: int
    actor_username: str
    decision: str
    comment: Optional[str] = None
    timestamp: datetime
    class Config:
        from_attributes = True

class ApprovalRequestResponse(BaseModel):
    id: int
    document_id: int
    submitted_by: str
    status: str
    created_at: datetime
    checker_id: Optional[str] = None
    checker_comment: Optional[str] = None
    checked_at: Optional[datetime] = None
    approver_id: Optional[str] = None
    approver_comment: Optional[str] = None
    approved_at: Optional[datetime] = None

    # Phase 8
    workflow_rule_id: Optional[int] = None
    current_step_order: int = 1
    step_results: List[ApprovalStepResultResponse] = []

    class Config:
        from_attributes = True

# Phase 8: Dynamic Workflow Management
class WorkflowStepBase(BaseModel):
    step_order: int
    label: str
    required_role: Optional[str] = None
    assigned_user_id: Optional[int] = None

class WorkflowStepCreate(WorkflowStepBase):
    pass

class WorkflowStepResponse(WorkflowStepBase):
    id: int
    class Config:
        from_attributes = True

class WorkflowRuleBase(BaseModel):
    name: str
    document_class: str
    is_active: bool = True
    apply_as_default: bool = False
    allowed_submitter_id: Optional[int] = None
    allowed_submitter_role: Optional[str] = None

class WorkflowRuleCreate(WorkflowRuleBase):
    steps: List[WorkflowStepCreate]

class WorkflowRuleResponse(WorkflowRuleBase):
    id: int
    steps: List[WorkflowStepResponse]
    class Config:
        from_attributes = True
