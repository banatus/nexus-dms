'use client';

import { useEffect, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiGetExpiringDocuments, apiGetArchivedDocuments, apiArchiveDocument, apiRestoreDocument, apiDownloadDocument } from '@/lib/api';

interface Doc {
  id: number; filename: string; document_class?: string; customer_id?: string;
  expires_at?: string; retention_days?: number; upload_date: string; version: number;
}

function daysLeft(expires_at: string): number {
  const diff = new Date(expires_at).getTime() - Date.now();
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function ExpiryBadge({ days }: { days: number }) {
  const color = days < 0 ? '#ef4444' : days < 7 ? '#f97316' : '#f59e0b';
  const label = days < 0 ? `หมดอายุแล้ว ${Math.abs(days)} วัน` : `เหลืออีก ${days} วัน`;
  return (
    <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600,
      background: `${color}20`, color, border: `1px solid ${color}40` }}>
      ⏰ {label}
    </span>
  );
}

export default function LifecyclePage() {
  const [tab, setTab] = useState<'expiring' | 'archived'>('expiring');
  const [expiring, setExpiring] = useState<Doc[]>([]);
  const [archived, setArchived] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(false);

  const loadData = async () => {
    setLoading(true);
    try {
      const [exp, arc] = await Promise.all([apiGetExpiringDocuments(30), apiGetArchivedDocuments()]);
      setExpiring(exp); setArchived(arc);
    } catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  useEffect(() => { loadData(); }, []);

  const handleArchive = async (doc: Doc) => {
    if (!confirm(`Archive "${doc.filename}"?`)) return;
    try { await apiArchiveDocument(doc.id); loadData(); }
    catch (e: unknown) { alert(e instanceof Error ? e.message : 'error'); }
  };

  const handleRestore = async (doc: Doc) => {
    try { await apiRestoreDocument(doc.id); loadData(); }
    catch (e: unknown) { alert(e instanceof Error ? e.message : 'error'); }
  };

  const btnBase: React.CSSProperties = {
    padding: '6px 12px', borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: 'pointer', border: 'none',
  };

  const DocRow = ({ doc, mode }: { doc: Doc; mode: 'expiring' | 'archived' }) => (
    <div style={{ padding: '14px 20px', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
      <div style={{ fontSize: 20 }}>📄</div>
      <div style={{ flex: 1, minWidth: 180 }}>
        <div style={{ fontSize: 14, fontWeight: 600, color: '#e6edf3' }}>
          {doc.filename}
          {doc.version > 1 && <span style={{ marginLeft: 6, padding: '1px 6px', borderRadius: 4, fontSize: 11, background: 'rgba(47,129,247,0.15)', color: '#2f81f7' }}>v{doc.version}</span>}
        </div>
        <div style={{ fontSize: 12, color: '#8b949e', marginTop: 2 }}>
          {doc.document_class && `${doc.document_class} · `}{doc.customer_id && `👤 ${doc.customer_id} · `}
          {new Date(doc.upload_date).toLocaleDateString('th-TH')}
        </div>
      </div>

      {mode === 'expiring' && doc.expires_at && <ExpiryBadge days={daysLeft(doc.expires_at)} />}
      {mode === 'archived' && <span style={{ padding: '3px 10px', borderRadius: 20, fontSize: 12, fontWeight: 600, background: 'rgba(139,92,246,0.15)', color: '#8b5cf6', border: '1px solid rgba(139,92,246,0.3)' }}>🗄️ Archived</span>}

      <div style={{ display: 'flex', gap: 6 }}>
        <button
          type="button"
          onClick={() =>
            void apiDownloadDocument(doc.id, doc.filename).catch((e: Error) =>
              alert(e.message || 'ดาวน์โหลดไม่สำเร็จ')
            )
          }
          style={{ ...btnBase, background: 'rgba(16,185,129,0.15)', color: '#10b981' }}
        >
          ⬇️
        </button>
        {mode === 'expiring' && (
          <button onClick={() => handleArchive(doc)} style={{ ...btnBase, background: 'rgba(139,92,246,0.15)', color: '#8b5cf6' }}>🗄️ Archive</button>
        )}
        {mode === 'archived' && (
          <button onClick={() => handleRestore(doc)} style={{ ...btnBase, background: 'rgba(47,129,247,0.15)', color: '#2f81f7' }}>↩️ Restore</button>
        )}
      </div>
    </div>
  );

  const currentList = tab === 'expiring' ? expiring : archived;

  return (
    <AppLayout>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: '#e6edf3', marginBottom: 6 }}>🕐 Document Lifecycle</h1>
        <p style={{ color: '#8b949e', marginBottom: 24, fontSize: 15 }}>จัดการอายุและสถานะเอกสาร</p>

        {/* Tabs */}
        <div style={{ display: 'flex', gap: 4, marginBottom: 20, background: 'rgba(255,255,255,0.04)', padding: 4, borderRadius: 10, width: 'fit-content' }}>
          {(['expiring', 'archived'] as const).map(t => (
            <button key={t} onClick={() => setTab(t)} style={{
              padding: '8px 22px', borderRadius: 8, fontWeight: 600, fontSize: 14, cursor: 'pointer', border: 'none',
              background: tab === t ? 'rgba(47,129,247,0.8)' : 'transparent',
              color: tab === t ? 'white' : '#8b949e',
            }}>
              {t === 'expiring' ? `⏰ Expiring Soon (${expiring.length})` : `🗄️ Archived (${archived.length})`}
            </button>
          ))}
        </div>

        <div className="glass" style={{ overflow: 'hidden' }}>
          {loading ? (
            <div style={{ padding: 24, color: '#8b949e' }}>⏳ กำลังโหลด...</div>
          ) : currentList.length === 0 ? (
            <div style={{ padding: 32, textAlign: 'center', color: '#8b949e', fontSize: 15 }}>
              {tab === 'expiring' ? '✅ ไม่มีเอกสารที่ใกล้หมดอายุใน 30 วัน' : '📭 ไม่มีเอกสารที่ถูก Archive'}
            </div>
          ) : (
            currentList.map(doc => <DocRow key={doc.id} doc={doc} mode={tab} />)
          )}
        </div>
      </div>
    </AppLayout>
  );
}
