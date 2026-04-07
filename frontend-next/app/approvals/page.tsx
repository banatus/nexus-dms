'use client';

import { useEffect, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiGetPendingApprovals, apiGetApprovalHistory, apiPostWorkflowAction, apiDownloadDocument } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface StepResult {
  actor_username: string;
  decision: string;
  comment?: string;
  timestamp: string;
  step_order: number;
}

interface ApprovalRequest {
  id: number; document_id: number; submitted_by: string; status: string; created_at: string;
  workflow_rule_id?: number;
  current_step_order: number;
  step_results: StepResult[];
}

export default function ApprovalsPage() {
  const { user, isAdmin } = useAuth();
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const [pending, setPending] = useState<ApprovalRequest[]>([]);
  const [history, setHistory] = useState<ApprovalRequest[]>([]);
  const [loading, setLoading] = useState(false);
  const [actionModal, setActionModal] = useState<{ id: number, status: string } | null>(null);
  const [comment, setComment] = useState('');

  const loadData = async () => {
    setLoading(true);
    try {
      const [p, h] = await Promise.all([apiGetPendingApprovals(), apiGetApprovalHistory()]);
      setPending(p); setHistory(h);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, []);

  const handleAction = async (decision: 'approve' | 'reject') => {
    if (!actionModal) return;
    try {
      await apiPostWorkflowAction(actionModal.id, decision, comment);
      setActionModal(null); setComment('');
      loadData();
    } catch (e: any) { alert(e.message || 'error'); }
  };

  const StatusBadge = ({ status }: { status: string }) => {
    const map: any = {
      pending_check: { label: '🟡 Waiting Check', color: '#f59e0b' },
      pending_approval: { label: '🟠 Waiting Final Approval', color: '#f97316' },
      approved: { label: '✅ Approved', color: '#10b981' },
      rejected: { label: '❌ Rejected', color: '#ef4444' },
    };
    
    let config = map[status];
    if (status.startsWith('pending_step_')) {
      const stepNum = status.split('_').pop();
      config = { label: `🪜 Step ${stepNum} In-Progress`, color: '#2f81f7' };
    }
    
    const s = config || { label: status, color: '#8b949e' };
    return <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 11, fontWeight: 700, background: `${s.color}20`, color: s.color, border: `1px solid ${s.color}40` }}>{s.label}</span>;
  };

  const list = tab === 'pending' ? pending : history;

  return (
    <AppLayout>
      <div style={{ maxWidth: 1000 }}>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: '#e6edf3', marginBottom: 6 }}>✅ Documents Approval</h1>
        <p style={{ color: '#8b949e', marginBottom: 24, fontSize: 15 }}>กระบวนการอนุมัติเอกสารแบบลำดับขั้น (Dynamic Workflows)</p>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: 'rgba(255,255,255,0.04)', padding: 4, borderRadius: 10, width: 'fit-content' }}>
          {(['pending', 'history'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '8px 22px', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer', border: 'none',
              background: tab === t ? 'rgba(47,129,247,0.8)' : 'transparent',
              color: tab === t ? 'white' : '#8b949e',
            }}>
              {t === 'pending' ? `⏳ Pending (${pending.length})` : '📜 History'}
            </button>
          ))}
        </div>

        <div className="glass" style={{ overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 24, color: '#8b949e' }}>⏳ กำลังโหลด...</div>
          ) : list.length === 0 ? (
            <div style={{ padding: 40, textAlign: 'center', color: '#8b949e' }}>ไม่มีข้อมูลในรายการนี้</div>
          ) : (
            list.map(req => (
              <div key={req.id} style={{ padding: '24px', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', alignItems: 'flex-start', gap: 16 }}>
                <div style={{ fontSize: 24, marginTop: 4 }}>📄</div>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                    <span style={{ fontSize: 16, fontWeight: 600, color: '#e6edf3' }}>Approval Request #{req.id}</span>
                    <StatusBadge status={req.status} />
                  </div>
                  <div style={{ fontSize: 13, color: '#8b949e', marginBottom: 12 }}>
                    ID เอกสาร: <span style={{ color: '#2f81f7' }}>{req.document_id}</span> · โดย: {req.submitted_by} · เมื่อ: {new Date(req.created_at).toLocaleString('th-TH')}
                  </div>
                  
                  {/* Step History */}
                  {req.step_results?.length > 0 && (
                    <div style={{ marginTop: 12, padding: '12px', background: 'rgba(255,255,255,0.02)', borderRadius: 8, border: '1px solid rgba(255,255,255,0.05)' }}>
                      <div style={{ fontSize: 11, color: '#8b949e', marginBottom: 8, textTransform: 'uppercase', letterSpacing: 0.5 }}>Workflow Progress</div>
                      {req.step_results.map((res, i) => (
                        <div key={i} style={{ display: 'flex', gap: 10, marginBottom: 8, fontSize: 13 }}>
                          <span style={{ color: res.decision === 'approve' ? '#10b981' : '#ef4444' }}>{res.decision === 'approve' ? '✅' : '❌'}</span>
                          <div>
                            <span style={{ color: '#e6edf3', fontWeight: 600 }}>{res.actor_username}</span>
                            <span style={{ color: '#8b949e', marginLeft: 8 }}>{res.comment || '(No comment)'}</span>
                            <div style={{ fontSize: 10, color: '#57606a' }}>{new Date(res.timestamp).toLocaleString('th-TH')}</div>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                
                <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                  <button
                    type="button"
                    onClick={() =>
                      void apiDownloadDocument(req.document_id, `doc-${req.document_id}`).catch((e: Error) =>
                        alert(e.message || 'ดาวน์โหลดไม่สำเร็จ')
                      )
                    }
                    style={{ padding: '8px 16px', borderRadius: 7, fontSize: 13, background: 'rgba(255,255,255,0.05)', color: '#8b949e', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer' }}
                  >
                    👁️ View Doc
                  </button>

                  {tab === 'pending' && (
                    <button 
                      onClick={() => setActionModal({ id: req.id, status: req.status })} 
                      style={{ padding: '8px 16px', borderRadius: 7, fontSize: 13, fontWeight: 600, background: '#2f81f7', color: 'white', border: 'none', cursor: 'pointer' }}
                    >
                      ⚡ Take Action
                    </button>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </div>

      {actionModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
          <div className="glass" style={{ width: '100%', maxWidth: 450, padding: 32 }}>
            <h2 style={{ fontSize: 20, color: '#e6edf3', marginBottom: 8 }}>บันทึกผลการตรวจสอบ</h2>
            <p style={{ color: '#8b949e', fontSize: 14, marginBottom: 20 }}>กรุณาระบุความเห็นของคุณสำหรับการตัดสินใจในขั้นตอนนี้</p>
            
            <textarea
              placeholder="ใส่ข้อความที่นี่..."
              autoFocus
              value={comment} onChange={e => setComment(e.target.value)}
              style={{ width: '100%', height: 120, padding: 12, borderRadius: 8, background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)', color: '#e6edf3', outline: 'none', fontSize: 14, marginBottom: 24 }}
            />
            
            <div style={{ display: 'flex', gap: 12 }}>
              <button onClick={() => handleAction('approve')} style={{ flex: 1, padding: '12px', borderRadius: 8, background: '#10b981', color: 'white', border: 'none', fontWeight: 600, cursor: 'pointer' }}>Approve ✅</button>
              <button onClick={() => handleAction('reject')} style={{ flex: 1, padding: '12px', borderRadius: 8, background: '#ef4444', color: 'white', border: 'none', fontWeight: 600, cursor: 'pointer' }}>Reject ❌</button>
              <button onClick={() => { setActionModal(null); setComment(''); }} style={{ flex: 1, padding: '12px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', color: '#8b949e', border: '1px solid rgba(255,255,255,0.1)', fontWeight: 600, cursor: 'pointer' }}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
