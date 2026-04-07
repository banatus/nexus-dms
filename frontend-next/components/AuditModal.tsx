'use client';

import { useEffect, useState } from 'react';
import { apiGetAuditTrail } from '@/lib/api';

interface AuditEntry { id: number; document_id: number; action: string; actor: string; timestamp: string; details?: string; }

const ACTION_COLORS: Record<string, string> = {
  DOCUMENT_UPLOADED: '#3b82f6', OCR_STARTED: '#8b5cf6', OCR_COMPLETED: '#10b981',
  AI_ANALYSIS_STARTED: '#f59e0b', AI_ANALYSIS_COMPLETED: '#10b981',
  INDEXING_STARTED: '#6366f1', DOCUMENT_READY: '#22c55e',
  STATUS_CHANGED: '#f43f5e', WORKFLOW_ERROR: '#ef4444',
};

interface Props { documentId: number; onClose: () => void; }

export default function AuditModal({ documentId, onClose }: Props) {
  const [logs, setLogs] = useState<AuditEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    apiGetAuditTrail(documentId)
      .then(setLogs)
      .catch(e => setError(e.message))
      .finally(() => setLoading(false));
  }, [documentId]);

  return (
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24,
    }} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass" style={{ width: '100%', maxWidth: 560, maxHeight: '80vh', display: 'flex', flexDirection: 'column', borderRadius: 16 }}>
        {/* Header */}
        <div style={{ padding: '20px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e6edf3' }}>📋 Audit Trail</h2>
            <div style={{ fontSize: 12, color: '#8b949e', marginTop: 2 }}>Document ID: {documentId}</div>
          </div>
          <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', fontSize: 20 }}>✕</button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '20px 24px' }}>
          {loading && <div style={{ color: '#8b949e', fontSize: 14 }}>⏳ กำลังโหลด...</div>}
          {error && <div style={{ color: '#ef4444', fontSize: 14 }}>❌ {error}</div>}
          {!loading && !error && logs.length === 0 && (
            <div style={{ color: '#8b949e', fontSize: 14 }}>ไม่พบประวัติการเคลื่อนไหว</div>
          )}
          {!loading && logs.map((log, i) => {
            const color = ACTION_COLORS[log.action] || '#8b949e';
            return (
              <div key={log.id} className="timeline-item">
                <div className="timeline-dot" style={{ borderColor: color }} />
                <div style={{ flex: 1 }}>
                  <div style={{ fontSize: 13, fontWeight: 600, color, marginBottom: 2 }}>
                    {log.action.replace(/_/g, ' ')}
                  </div>
                  <div style={{ fontSize: 11, color: '#8b949e', marginBottom: log.details ? 6 : 0 }}>
                    โดย: {log.actor} · {new Date(log.timestamp).toLocaleString('th-TH')}
                  </div>
                  {log.details && (
                    <div style={{ fontSize: 12, color: '#8b949e', background: 'rgba(255,255,255,0.03)', padding: '6px 10px', borderRadius: 6 }}>
                      {log.details}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
