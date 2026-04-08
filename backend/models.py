from sqlalchemy import Column, Integer, String, DateTime, Boolean, JSON, ForeignKey
from sqlalchemy.orm import relationship
from database import Base
import datetime

class Document(Base):
    __tablename__ = "documents"

    id = Column(Integer, primary_key=True, index=True)
    filename = Column(String, index=True)
    file_type = Column(String)                          # pdf, jpeg, tiff
    storage_path = Column(String)                       # path in minio
    upload_date = Column(DateTime, default=datetime.datetime.utcnow)
    customer_id = Column(String, index=True, nullable=True)
    document_class = Column(String, index=True, nullable=True)  # AI classification
    summary = Column(String, nullable=True)             # AI generated summary
    extracted_data = Column(JSON, nullable=True)        # Phase 7: Structured AI output
    status = Column(String, default="uploaded")         # uploaded, processing, indexed, error, archived

    # Phase 5: Versioning
    version = Column(Integer, default=1, nullable=False)
    parent_document_id = Column(Integer, nullable=True, index=True)  # FK to original doc

    # Phase 5: Retention
    retention_days = Column(Integer, nullable=True)     # e.g. 2555 = 7 years
    expires_at = Column(DateTime, nullable=True)        # computed on upload

    # Phase 5: Archive
    archived = Column(Boolean, default=False, nullable=False)

class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, index=True)
    action = Column(String) 
    actor = Column(String)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)
    details = Column(String, nullable=True)

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    username = Column(String, unique=True, index=True)
    hashed_password = Column(String)
    role = Column(String, default="staff") # staff, admin
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Relationships
    workflow_steps = relationship("WorkflowStepConfig", back_populates="assigned_user")


# Phase 6: Approval Workflow
class ApprovalRequest(Base):
    __tablename__ = "approval_requests"

    id = Column(Integer, primary_key=True, index=True)
    document_id = Column(Integer, index=True, nullable=False)
    submitted_by = Column(String, nullable=False)
    # Status: pending_check → pending_approval → approved / rejected
    # In Phase 8, status will be "pending_step_{step_order}"
    status = Column(String, default="pending_check", nullable=False)
    created_at = Column(DateTime, default=datetime.datetime.utcnow)

    # Phase 8: Dynamic Tracking
    workflow_rule_id = Column(Integer, ForeignKey("workflow_rules.id"), nullable=True)
    current_step_order = Column(Integer, default=1) # 1, 2, 3...
    
    rule = relationship("WorkflowRule")
    step_results = relationship("ApprovalStepResult", back_populates="approval", cascade="all, delete-orphan")

    # Checker stage (Staff)
    checker_id = Column(String, nullable=True)
    checker_comment = Column(String, nullable=True)
    checked_at = Column(DateTime, nullable=True)

    # Approver stage (Admin)
    approver_id = Column(String, nullable=True)
    approver_comment = Column(String, nullable=True)
    approved_at = Column(DateTime, nullable=True)

class WorkflowRule(Base):
    __tablename__ = "workflow_rules"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, index=True)
    document_class = Column(String, unique=True, index=True) # e.g. "Invoice"
    is_active = Column(Boolean, default=True)
    # If True, this rule is used when no class-specific rule matches.
    apply_as_default = Column(Boolean, default=False, nullable=False)
    # Submitter restriction: None = any user, specific user/role
    allowed_submitter_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    allowed_submitter_role = Column(String, nullable=True)  # "staff", "admin", or None = any
    
    steps = relationship("WorkflowStepConfig", back_populates="rule", cascade="all, delete-orphan", order_by="WorkflowStepConfig.step_order")
    allowed_submitter = relationship("User", foreign_keys=[allowed_submitter_id])

class WorkflowStepConfig(Base):
    __tablename__ = "workflow_steps_config"
    id = Column(Integer, primary_key=True, index=True)
    rule_id = Column(Integer, ForeignKey("workflow_rules.id"))
    step_order = Column(Integer) # 1, 2, 3...
    label = Column(String) # e.g. "Manager Approval"
    required_role = Column(String, nullable=True) # "staff" or "admin"
    assigned_user_id = Column(Integer, ForeignKey("users.id"), nullable=True)

    rule = relationship("WorkflowRule", back_populates="steps")
    assigned_user = relationship("User", back_populates="workflow_steps")

class ApprovalStepResult(Base):
    __tablename__ = "approval_step_results"
    id = Column(Integer, primary_key=True, index=True)
    approval_id = Column(Integer, ForeignKey("approval_requests.id"))
    step_order = Column(Integer)
    actor_username = Column(String)
    decision = Column(String) # approve, reject
    comment = Column(String, nullable=True)
    timestamp = Column(DateTime, default=datetime.datetime.utcnow)

    approval = relationship("ApprovalRequest", back_populates="step_results")
