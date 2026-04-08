'use client';

import { useState, useEffect } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiListWorkflows, apiSaveWorkflow, apiDeleteWorkflow, apiListUsers, apiGetApprovalHistory, apiGetPendingApprovals } from '@/lib/api';

interface WorkflowStep {
  id?: number;
  step_order: number;
  label: string;
  required_role?: string;
  assigned_user_id?: number;
}

interface WorkflowRule {
  id?: number;
  name: string;
  document_class: string;
  is_active: boolean;
  apply_as_default?: boolean;
  steps: WorkflowStep[];
  allowed_submitter_id?: number;
  allowed_submitter_role?: string;
}

interface ApprovalRequest {
  id: number;
  document_id: number;
  submitted_by: string;
  status: string;
  created_at: string;
  workflow_rule_id?: number;
  current_step_order: number;
  step_results: { actor_username: string; decision: string; comment?: string; timestamp: string; step_order: number }[];
}

const ROLE_COLOR: Record<string, string> = {
  admin: '#f97316',
  staff: '#2f81f7',
  specific: '#10b981',
};

const STATUS_MAP: Record<string, { label: string; color: string }> = {
  pending_check:    { label: '⏳ Waiting Check',           color: '#f59e0b' },
  pending_approval: { label: '🟠 Waiting Approval',        color: '#f97316' },
  approved:         { label: '✅ Approved',                color: '#10b981' },
  rejected:         { label: '❌ Rejected',                color: '#ef4444' },
};

function StatusBadge({ status }: { status: string }) {
  let cfg = STATUS_MAP[status];
  if (!cfg && status.startsWith('pending_step_')) {
    const n = status.split('_').pop();
    cfg = { label: `🪜 Step ${n} In-Progress`, color: '#2f81f7' };
  }
  const s = cfg || { label: status, color: '#8b949e' };
  return (
    <span style={{
      padding: '3px 12px', borderRadius: 20, fontSize: 11, fontWeight: 700,
      background: `${s.color}22`, color: s.color, border: `1px solid ${s.color}44`,
    }}>{s.label}</span>
  );
}

export default function WorkflowPage() {
  const [workflows, setWorkflows] = useState<WorkflowRule[]>([]);
  const [users, setUsers]         = useState<any[]>([]);
  const [approvals, setApprovals] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading]     = useState(true);
  const [editing, setEditing]     = useState<WorkflowRule | null>(null);
  const [expandedWf, setExpandedWf] = useState<number | null>(null);

  useEffect(() => { loadData(); }, []);

  async function loadData() {
    setLoading(true);
    try {
      const [wData, uData, hData, pData] = await Promise.all([
        apiListWorkflows(),
        apiListUsers(),
        apiGetApprovalHistory(),
        apiGetPendingApprovals(),
      ]);
      setWorkflows(wData);
      setUsers(uData);
      // Merge pending + history, deduplicate by id
      const all = [...pData, ...hData];
      const unique = Array.from(new Map(all.map((a: ApprovalRequest) => [a.id, a])).values());
      setApprovals(unique as ApprovalRequest[]);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    try {
      await apiSaveWorkflow(editing);
      setEditing(null);
      loadData();
    } catch (err: any) { alert(err.message); }
  };

  const addStep = () => {
    if (!editing) return;
    const nextOrder = editing.steps.length + 1;
    setEditing({ ...editing, steps: [...editing.steps, { step_order: nextOrder, label: `Step ${nextOrder}`, required_role: 'staff' }] });
  };

  const removeStep = (idx: number) => {
    if (!editing) return;
    setEditing({ ...editing, steps: editing.steps.filter((_, i) => i !== idx).map((s, i) => ({ ...s, step_order: i + 1 })) });
  };

  const updateStep = (idx: number, fields: Partial<WorkflowStep>) => {
    if (!editing) return;
    const steps = [...editing.steps];
    steps[idx] = { ...steps[idx], ...fields };
    setEditing({ ...editing, steps });
  };

  const getUserName = (id?: number) => users.find(u => Number(u.id) === Number(id))?.username || null;

  // Group approvals by workflow rule id
  const getWorkflowApprovals = (ruleId?: number) =>
    approvals.filter(a => a.workflow_rule_id === ruleId);

  return (
    <AppLayout>
      <div style={{ maxWidth: 1100, margin: '0 auto' }}>

        {/* ── Header ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 28 }}>
          <div>
            <h1 style={{ fontSize: 26, fontWeight: 700, color: '#e6edf3', marginBottom: 4 }}>⚙️ Workflow Management</h1>
            <p style={{ color: '#8b949e', fontSize: 14 }}>กำหนดขั้นตอนการอนุมัติ · ติดตามสถานะ · เห็นภาพรวมทั้งระบบ</p>
          </div>
          <button
            onClick={() => setEditing({ name: '', document_class: '', is_active: true, apply_as_default: false, steps: [] })}
            style={{ padding: '10px 22px', background: '#238636', color: 'white', border: 'none', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 14 }}
          >+ Create Rule</button>
        </div>

        {loading ? (
          <p style={{ color: '#8b949e' }}>⏳ กำลังโหลด...</p>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {workflows.map(w => {
              const wApprovals = getWorkflowApprovals(w.id);
              const pending    = wApprovals.filter(a => a.status.startsWith('pending'));
              const done       = wApprovals.filter(a => !a.status.startsWith('pending'));
              const isExpanded = expandedWf === w.id;

              return (
                <div key={w.id} className="glass" style={{ borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.07)' }}>

                  {/* ── Card Header ── */}
                  <div style={{ padding: '20px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 8 }}>
                        <h3 style={{ fontSize: 17, color: '#e6edf3', fontWeight: 700 }}>{w.name}</h3>
                        <span style={{ fontSize: 11, padding: '2px 10px', borderRadius: 10, background: 'rgba(47,129,247,0.12)', color: '#2f81f7', border: '1px solid rgba(47,129,247,0.25)', fontWeight: 600 }}>
                          {w.document_class}
                        </span>
                        {w.apply_as_default && (
                          <span style={{ fontSize: 11, padding: '2px 10px', borderRadius: 10, background: 'rgba(16,185,129,0.12)', color: '#10b981', border: '1px solid rgba(16,185,129,0.25)', fontWeight: 700 }}>
                            Default Fallback
                          </span>
                        )}
                        {!w.is_active && <span style={{ fontSize: 11, padding: '2px 10px', borderRadius: 10, background: 'rgba(239,68,68,0.1)', color: '#ef4444', border: '1px solid rgba(239,68,68,0.2)' }}>Inactive</span>}
                      </div>

                      {/* ── Step Flow Visual ── */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: 0, flexWrap: 'wrap', marginTop: 12 }}>
                        {/* Submitter bubble */}
                        {(() => {
                          const subName = w.allowed_submitter_id ? getUserName(w.allowed_submitter_id) : null;
                          const subRole = w.allowed_submitter_role;
                          const label = subName ? subName : subRole ? `Role: ${subRole}` : 'Any User';
                          const isRestricted = !!(subName || subRole);
                          return (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginRight: 4 }}>
                              <div style={{ width: 42, height: 42, borderRadius: '50%', background: isRestricted ? 'rgba(16,185,129,0.15)' : 'rgba(139,148,158,0.15)', border: `2px solid ${isRestricted ? 'rgba(16,185,129,0.4)' : 'rgba(139,148,158,0.3)'}`, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>👤</div>
                              <span style={{ fontSize: 10, color: isRestricted ? '#10b981' : '#8b949e', marginTop: 4, textAlign: 'center', fontWeight: isRestricted ? 700 : 400 }}>
                                ผู้เสนอ<br/>
                                <span style={{ fontWeight: 400, color: isRestricted ? '#6ee7b7' : '#57606a' }}>({label})</span>
                              </span>
                            </div>
                          );
                        })()}

                        {w.steps.map((step, idx) => {
                          const roleColor = ROLE_COLOR[step.required_role || 'staff'] || '#8b949e';
                          const assignedName = step.assigned_user_id ? getUserName(step.assigned_user_id) : null;
                          return (
                            <div key={idx} style={{ display: 'flex', alignItems: 'center' }}>
                              {/* Arrow */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 0, margin: '0 4px' }}>
                                <div style={{ height: 2, width: 28, background: `linear-gradient(90deg, rgba(139,148,158,0.3), ${roleColor}88)` }} />
                                <div style={{ width: 0, height: 0, borderLeft: `7px solid ${roleColor}88`, borderTop: '4px solid transparent', borderBottom: '4px solid transparent' }} />
                              </div>
                              {/* Step bubble */}
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                                <div style={{
                                  width: 42, height: 42, borderRadius: '50%',
                                  background: `${roleColor}18`, border: `2px solid ${roleColor}55`,
                                  display: 'flex', alignItems: 'center', justifyContent: 'center',
                                  fontSize: 18
                                }}>
                                  {step.required_role === 'admin' ? '👔' : '🧑‍💼'}
                                </div>
                                <span style={{ fontSize: 10, color: roleColor, marginTop: 4, textAlign: 'center', fontWeight: 600 }}>
                                  Step {step.step_order}<br/>
                                  <span style={{ color: '#8b949e', fontWeight: 400 }}>
                                    {assignedName || step.required_role}
                                  </span>
                                </span>
                              </div>
                            </div>
                          );
                        })}

                        {/* Final approved */}
                        <div style={{ display: 'flex', alignItems: 'center' }}>
                          <div style={{ height: 2, width: 28, background: 'linear-gradient(90deg, rgba(16,185,129,0.3), #10b98188)' }} />
                          <div style={{ width: 0, height: 0, borderLeft: '7px solid #10b98188', borderTop: '4px solid transparent', borderBottom: '4px solid transparent' }} />
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                          <div style={{ width: 38, height: 38, borderRadius: '50%', background: 'rgba(16,185,129,0.15)', border: '2px solid rgba(16,185,129,0.4)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 18 }}>✅</div>
                          <span style={{ fontSize: 10, color: '#10b981', marginTop: 4, textAlign: 'center', fontWeight: 600 }}>Approved</span>
                        </div>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                      <button onClick={() => setExpandedWf(isExpanded ? null : (w.id ?? null))} style={{ padding: '7px 14px', background: 'rgba(47,129,247,0.1)', color: '#2f81f7', border: '1px solid rgba(47,129,247,0.2)', borderRadius: 7, cursor: 'pointer', fontSize: 12, fontWeight: 600 }}>
                        {isExpanded ? '▲ ซ่อน' : `▼ ดู Requests (${wApprovals.length})`}
                      </button>
                      <button onClick={() => setEditing(w)} style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', fontSize: 18 }}>✏️</button>
                      <button onClick={async () => { if (confirm('Delete?')) { await apiDeleteWorkflow(w.id!); loadData(); } }} style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', fontSize: 18 }}>🗑️</button>
                    </div>
                  </div>

                  {/* ── Stats bar ── */}
                  <div style={{ padding: '10px 24px 14px', display: 'flex', gap: 20, borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                    <span style={{ fontSize: 12, color: '#f59e0b' }}>⏳ Pending: <strong>{pending.length}</strong></span>
                    <span style={{ fontSize: 12, color: '#10b981' }}>✅ Completed: <strong>{done.filter(a => a.status === 'approved').length}</strong></span>
                    <span style={{ fontSize: 12, color: '#ef4444' }}>❌ Rejected: <strong>{done.filter(a => a.status === 'rejected').length}</strong></span>
                    <span style={{ fontSize: 12, color: '#8b949e' }}>📋 Total: <strong>{wApprovals.length}</strong></span>
                  </div>

                  {/* ── Expandable Approval Requests ── */}
                  {isExpanded && (
                    <div style={{ borderTop: '1px solid rgba(255,255,255,0.06)', background: 'rgba(0,0,0,0.2)' }}>
                      {wApprovals.length === 0 ? (
                        <div style={{ padding: '24px', color: '#57606a', textAlign: 'center', fontSize: 13 }}>ยังไม่มีรายการขออนุมัติ</div>
                      ) : (
                        wApprovals.map(req => (
                          <div key={req.id} style={{ padding: '18px 24px', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                            
                            {/* Doc icon */}
                            <div style={{ fontSize: 22, marginTop: 2 }}>📄</div>

                            <div style={{ flex: 1 }}>
                              {/* Request meta */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6, flexWrap: 'wrap' }}>
                                <span style={{ color: '#e6edf3', fontWeight: 600, fontSize: 14 }}>Request #{req.id}</span>
                                <StatusBadge status={req.status} />
                                <span style={{ fontSize: 11, color: '#57606a' }}>Doc ID: {req.document_id}</span>
                              </div>

                              {/* Submitter → Approver Timeline */}
                              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10, flexWrap: 'wrap' }}>
                                {/* Submitter */}
                                <div style={{ display: 'flex', alignItems: 'center', gap: 6, background: 'rgba(139,148,158,0.1)', border: '1px solid rgba(139,148,158,0.2)', padding: '4px 10px', borderRadius: 20 }}>
                                  <span style={{ fontSize: 13 }}>👤</span>
                                  <span style={{ fontSize: 12, color: '#c9d1d9', fontWeight: 600 }}>{req.submitted_by}</span>
                                  <span style={{ fontSize: 10, color: '#57606a' }}>เสนอเมื่อ {new Date(req.created_at).toLocaleDateString('th-TH')}</span>
                                </div>

                                {/* Arrow with step info */}
                                {w.steps.map(step => {
                                  const isDone = req.current_step_order > step.step_order || req.status === 'approved' || req.status === 'rejected';
                                  const isCurrent = req.current_step_order === step.step_order && req.status.startsWith('pending');
                                  const stepResult = req.step_results?.find(r => r.step_order === step.step_order);
                                  const roleColor = ROLE_COLOR[step.required_role || 'staff'];
                                  return (
                                    <div key={step.step_order} style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                      <span style={{ color: '#57606a', fontSize: 14 }}>→</span>
                                      <div style={{
                                        display: 'flex', alignItems: 'center', gap: 6, padding: '4px 10px', borderRadius: 20,
                                        background: isCurrent ? `${roleColor}18` : isDone ? 'rgba(16,185,129,0.1)' : 'rgba(255,255,255,0.04)',
                                        border: `1px solid ${isCurrent ? roleColor + '44' : isDone ? 'rgba(16,185,129,0.3)' : 'rgba(255,255,255,0.08)'}`,
                                      }}>
                                        <span style={{ fontSize: 13 }}>{isDone ? '✅' : isCurrent ? '⏳' : '⬜'}</span>
                                        <div>
                                          <span style={{ fontSize: 12, color: isCurrent ? roleColor : isDone ? '#10b981' : '#57606a', fontWeight: 600 }}>
                                            {step.label}
                                          </span>
                                          {stepResult && (
                                            <div style={{ fontSize: 10, color: '#8b949e' }}>
                                              โดย <strong style={{ color: '#c9d1d9' }}>{stepResult.actor_username}</strong>
                                              {stepResult.comment && ` · "${stepResult.comment}"`}
                                            </div>
                                          )}
                                          {isCurrent && !stepResult && (
                                            <div style={{ fontSize: 10, color: roleColor }}>รอ: {step.required_role}</div>
                                          )}
                                        </div>
                                      </div>
                                    </div>
                                  );
                                })}

                                {/* Final status */}
                                {(req.status === 'approved' || req.status === 'rejected') && (
                                  <>
                                    <span style={{ color: '#57606a', fontSize: 14 }}>→</span>
                                    <div style={{
                                      display: 'flex', alignItems: 'center', gap: 6, padding: '4px 12px', borderRadius: 20,
                                      background: req.status === 'approved' ? 'rgba(16,185,129,0.15)' : 'rgba(239,68,68,0.12)',
                                      border: `1px solid ${req.status === 'approved' ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.3)'}`,
                                    }}>
                                      <span style={{ fontSize: 12, color: req.status === 'approved' ? '#10b981' : '#ef4444', fontWeight: 700 }}>
                                        {req.status === 'approved' ? '✅ Approved' : '❌ Rejected'}
                                      </span>
                                    </div>
                                  </>
                                )}
                              </div>
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ── Edit / Create Modal ── */}
        {editing && (
          <div style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.8)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 100, padding: 20 }}>
            <form onSubmit={handleSave} className="glass" style={{ width: '100%', maxWidth: 600, padding: 32, maxHeight: '90vh', overflowY: 'auto' }}>
              <h2 style={{ color: '#e6edf3', marginBottom: 20 }}>{editing.id ? 'Edit' : 'Create'} Workflow Rule</h2>

              <div style={{ marginBottom: 16 }}>
                <label style={{ display: 'block', color: '#8b949e', fontSize: 12, marginBottom: 8 }}>Rule Name</label>
                <input required value={editing.name} onChange={e => setEditing({ ...editing, name: e.target.value })}
                  placeholder="e.g. Invoice Approval Process"
                  style={{ width: '100%', padding: '10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6, color: '#e6edf3' }} />
              </div>

              <div style={{ marginBottom: 20 }}>
                <label style={{ display: 'block', color: '#8b949e', fontSize: 12, marginBottom: 8 }}>Document Class (Category)</label>
                <input required value={editing.document_class} onChange={e => setEditing({ ...editing, document_class: e.target.value })}
                  placeholder="e.g. Invoice"
                  style={{ width: '100%', padding: '10px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6, color: '#e6edf3' }} />
              </div>

              <div style={{ marginBottom: 20, padding: 12, borderRadius: 10, background: 'rgba(47,129,247,0.06)', border: '1px solid rgba(47,129,247,0.2)' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 10, color: '#c9d1d9', fontSize: 13, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={!!editing.apply_as_default}
                    onChange={e => setEditing({ ...editing, apply_as_default: e.target.checked })}
                  />
                  ใช้ Rule นี้เป็นค่าเริ่มต้นเมื่อเอกสารไม่ match class อื่น (Default Fallback)
                </label>
                <p style={{ marginTop: 8, marginBottom: 0, fontSize: 11, color: '#8b949e' }}>
                  ถ้าเปิดใช้งาน ระบบจะใช้ rule นี้สำหรับเอกสารที่ AI จัด class แล้วไม่ตรงกับ rule เฉพาะทางใดๆ
                </p>
              </div>

              {/* ── Submitter Restriction ── */}
              <div style={{ marginBottom: 20, padding: 16, background: 'rgba(16,185,129,0.06)', border: '1px solid rgba(16,185,129,0.15)', borderRadius: 10 }}>
                <label style={{ display: 'block', color: '#6ee7b7', fontSize: 13, fontWeight: 600, marginBottom: 12 }}>👤 ผู้เสนอเอกสาร (Submitter)</label>
                <select
                  value={
                    editing.allowed_submitter_id ? `user:${editing.allowed_submitter_id}` :
                    editing.allowed_submitter_role ? `role:${editing.allowed_submitter_role}` : 'any'
                  }
                  onChange={e => {
                    const v = e.target.value;
                    if (v === 'any') {
                      setEditing({ ...editing, allowed_submitter_id: undefined, allowed_submitter_role: undefined });
                    } else if (v.startsWith('role:')) {
                      setEditing({ ...editing, allowed_submitter_role: v.replace('role:', ''), allowed_submitter_id: undefined });
                    } else if (v.startsWith('user:')) {
                      setEditing({ ...editing, allowed_submitter_id: parseInt(v.replace('user:', '')), allowed_submitter_role: undefined });
                    }
                  }}
                  style={{ width: '100%', padding: '10px', background: '#0d1117', color: '#e6edf3', border: '1px solid rgba(16,185,129,0.25)', borderRadius: 6, fontSize: 13 }}
                >
                  <option value="any">🌐 Any User (ทุกคนส่งได้)</option>
                  <option value="role:staff">👨‍💼 เฉพาะ Role: Staff</option>
                  <option value="role:admin">👔 เฉพาะ Role: Admin</option>
                  {users.map(u => (
                    <option key={u.id} value={`user:${u.id}`}>👤 เฉพาะ: {u.username} ({u.role})</option>
                  ))}
                </select>
                {(editing.allowed_submitter_id || editing.allowed_submitter_role) && (
                  <p style={{ fontSize: 11, color: '#8b949e', marginTop: 8 }}>⚠️ เฉพาะผู้ที่กำหนดเท่านั้นที่สามารถส่งเอกสารประเภทนี้ขออนุมัติได้</p>
                )}
              </div>

              <div style={{ marginBottom: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                  <label style={{ color: '#e6edf3', fontSize: 14, fontWeight: 600 }}>Workflow Steps</label>
                  <button type="button" onClick={addStep} style={{ color: '#2f81f7', background: 'none', border: 'none', cursor: 'pointer', fontSize: 13 }}>+ Add Step</button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {editing.steps.map((step, idx) => (
                    <div key={idx} style={{ padding: 12, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)', borderRadius: 8 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 10 }}>
                        <span style={{ color: '#2f81f7', fontWeight: 600, fontSize: 12 }}>#{step.step_order}</span>
                        <button type="button" onClick={() => removeStep(idx)} style={{ color: '#ef4444', background: 'none', border: 'none', cursor: 'pointer', fontSize: 11 }}>Remove</button>
                      </div>
                      <input value={step.label} onChange={e => updateStep(idx, { label: e.target.value })}
                        placeholder="Step Label"
                        style={{ width: '100%', padding: '8px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.05)', borderRadius: 4, color: '#e6edf3', fontSize: 13, marginBottom: 8 }} />
                      <div style={{ display: 'flex', gap: 10 }}>
                        <select value={step.required_role || ''} onChange={e => updateStep(idx, { required_role: e.target.value, assigned_user_id: undefined })}
                          style={{ flex: 1, padding: '8px', background: '#0d1117', color: '#e6edf3', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 4, fontSize: 12 }}>
                          <option value="staff">Role: Staff</option>
                          <option value="admin">Role: Admin</option>
                          <option value="specific">Specific User</option>
                        </select>
                        {step.required_role === 'specific' && (
                          <select value={step.assigned_user_id || ''} onChange={e => updateStep(idx, { assigned_user_id: parseInt(e.target.value) })}
                            style={{ flex: 1, padding: '8px', background: '#0d1117', color: '#e6edf3', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 4, fontSize: 12 }}>
                            <option value="">Select User...</option>
                            {users.map(u => <option key={u.id} value={u.id}>{u.username}</option>)}
                          </select>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 12, marginTop: 32 }}>
                <button type="submit" style={{ flex: 1, padding: '12px', background: '#2f81f7', color: 'white', border: 'none', borderRadius: 6, cursor: 'pointer', fontWeight: 600 }}>Save Rule</button>
                <button type="button" onClick={() => setEditing(null)} style={{ flex: 1, padding: '12px', background: 'rgba(255,255,255,0.05)', color: '#8b949e', border: '1px solid rgba(255,255,255,0.1)', borderRadius: 6, cursor: 'pointer' }}>Cancel</button>
              </div>
            </form>
          </div>
        )}
      </div>
    </AppLayout>
  );
}
