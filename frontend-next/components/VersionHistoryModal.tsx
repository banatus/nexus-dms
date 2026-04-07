'use client';

import { useEffect, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiGetDocumentVersions, apiGetAuditTrail, apiUploadNewVersion, apiDownloadDocument } from '@/lib/api';

interface Doc {
  id: number; filename: string; version: number; status: string;
  upload_date: string; expires_at?: string; retention_days?: number;
  document_class?: string;
}

interface Props { documentId: number; onClose: () => void; }

export default function VersionHistoryModal({ documentId, onClose }: Props) {
  const [versions, setVersions] = useState<Doc[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [uploadMsg, setUploadMsg] = useState('');

  useEffect(() => {
    apiGetDocumentVersions(documentId)
      .then(setVersions)
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [documentId]);

  const handleNewVersion = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true); setUploadMsg('');
    try {
      await apiUploadNewVersion(documentId, file);
      const updated = await apiGetDocumentVersions(documentId);
      setVersions(updated);
      setUploadMsg('✅ อัปโหลดเวอร์ชันใหม่สำเร็จ!');
    } catch (err: unknown) {
      setUploadMsg('❌ ' + (err instanceof Error ? err.message : 'error'));
    } finally { setUploading(false); }
  };

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)', backdropFilter: 'blur(4px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}
      onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="glass" style={{ width: '100%', maxWidth: 580, maxHeight: '80vh', display: 'flex', flexDirection: 'column', borderRadius: 16 }}>
        {/* Header */}
        <div style={{ padding: '18px 24px', borderBottom: '1px solid rgba(255,255,255,0.06)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div>
            <h2 style={{ fontSize: 16, fontWeight: 700, color: '#e6edf3' }}>📚 Version History</h2>
            <div style={{ fontSize: 12, color: '#8b949e', marginTop: 2 }}>Document ID: {documentId} · {versions.length} version(s)</div>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <label style={{ padding: '8px 14px', borderRadius: 8, fontSize: 13, fontWeight: 600, cursor: 'pointer',
              background: 'rgba(47,129,247,0.15)', border: '1px solid rgba(47,129,247,0.3)', color: '#2f81f7' }}>
              {uploading ? '⏳...' : '⬆️ New Version'}
              <input type="file" style={{ display: 'none' }} onChange={handleNewVersion} accept=".pdf,.png,.jpg,.jpeg,.tiff" />
            </label>
            <button onClick={onClose} style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', fontSize: 20 }}>✕</button>
          </div>
        </div>

        {uploadMsg && (
          <div style={{ padding: '10px 24px', fontSize: 13,
            color: uploadMsg.startsWith('✅') ? '#10b981' : '#ef4444',
            background: uploadMsg.startsWith('✅') ? 'rgba(16,185,129,0.08)' : 'rgba(239,68,68,0.08)' }}>
            {uploadMsg}
          </div>
        )}

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
          {loading && <div style={{ color: '#8b949e' }}>⏳ กำลังโหลด...</div>}
          {!loading && versions.map((v, i) => (
            <div key={v.id} style={{ display: 'flex', gap: 14, marginBottom: 16, paddingBottom: 16,
              borderBottom: i < versions.length - 1 ? '1px solid rgba(255,255,255,0.05)' : 'none', alignItems: 'center' }}>
              <div style={{ width: 36, height: 36, borderRadius: '50%', background: i === versions.length - 1 ? 'rgba(47,129,247,0.2)' : 'rgba(255,255,255,0.06)',
                border: `2px solid ${i === versions.length - 1 ? '#2f81f7' : 'rgba(255,255,255,0.1)'}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 13, fontWeight: 700,
                color: i === versions.length - 1 ? '#2f81f7' : '#8b949e', flexShrink: 0 }}>
                v{v.version}
              </div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 14, color: '#e6edf3', fontWeight: 500 }}>{v.filename}</div>
                <div style={{ fontSize: 12, color: '#8b949e', marginTop: 2 }}>
                  {new Date(v.upload_date).toLocaleString('th-TH')}
                  {i === versions.length - 1 && <span style={{ color: '#2f81f7', marginLeft: 8, fontWeight: 600 }}>● Current</span>}
                </div>
              </div>
              <button
                type="button"
                onClick={() =>
                  void apiDownloadDocument(v.id, v.filename).catch((e: Error) =>
                    alert(e.message || 'ดาวน์โหลดไม่สำเร็จ')
                  )
                }
                style={{ padding: '6px 12px', borderRadius: 7, fontSize: 12, cursor: 'pointer',
                  background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', color: '#10b981' }}
              >
                ⬇️
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
