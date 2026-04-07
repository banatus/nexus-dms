'use client';

import { useState, useCallback, useEffect } from 'react';
import AppLayout from '@/components/AppLayout';
import AuditModal from '@/components/AuditModal';
import VersionHistoryModal from '@/components/VersionHistoryModal';
import { apiSearch, apiDeleteDocument, apiDownloadDocument, apiSubmitApproval } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

interface SearchResult {
  document_id: number;
  filename: string;
  content: string;
  customer_id?: string;
  document_class?: string;
  summary?: string;
  extracted_data?: Record<string, any>;
  status: string;
  version: number;
}

const CLASS_COLORS: Record<string, string> = {
  'KYC Form': '#2f81f7', 'ID Card': '#10b981', 'Loan Agreement': '#f59e0b',
  'Invoice': '#8b5cf6', 'Bank Statement': '#06b6d4', 'Internal Memo': '#ec4899',
  'Commercial Invoice': '#8b5cf6',
};

const STATUS_MAP: Record<string, { label: string, color: string }> = {
  'uploaded': { label: '🆕 Uploaded', color: '#8b949e' },
  'indexed': { label: '📄 Ready', color: '#8b949e' },
  'pending_check': { label: '🟡 Pending Check', color: '#f59e0b' },
  'pending_approval': { label: '🟠 Pending Approval', color: '#f97316' },
  'approved': { label: '✅ Approved', color: '#10b981' },
  'rejected': { label: '❌ Rejected', color: '#ef4444' },
  'archived': { label: '🗄️ Archived', color: '#8b5cf6' },
};
export default function DiscoveryPage() {
  const { isAdmin } = useAuth();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [auditDocId, setAuditDocId] = useState<number | null>(null);
  const [versionDocId, setVersionDocId] = useState<number | null>(null);
  const [filterClass, setFilterClass] = useState('All');
  const [filterStatus, setFilterStatus] = useState('All');

  const handleSearch = useCallback(async (e?: React.FormEvent, searchQuery?: string) => {
    e?.preventDefault();
    const q = searchQuery !== undefined ? searchQuery : query;
    setLoading(true);
    setSearched(true);
    try {
      const data = await apiSearch(q);
      setResults(data.results || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => {
    handleSearch(undefined, '');
  }, [handleSearch]);

  const handleDelete = async (docId: number, filename: string) => {
    if (!confirm(`ต้องการลบ "${filename}" ใช่หรือไม่?`)) return;
    try {
      await apiDeleteDocument(docId);
      setResults(prev => prev.filter(r => r.document_id !== docId));
    } catch (err) {
      alert('ลบไม่สำเร็จ: ' + (err instanceof Error ? err.message : 'Unknown error'));
    }
  };

  const handleSubmitApproval = async (docId: number) => {
    try {
      await apiSubmitApproval(docId);
      alert('ส่งขออนุมัติสำเร็จ! ✅');
      handleSearch();
    } catch (err: any) {
      alert('เกิดข้อผิดพลาด: ' + (err.message || 'error'));
    }
  };

  return (
    <AppLayout>
      <div>
        <h1 style={{ fontSize: 24, fontWeight: 700, color: '#e6edf3', marginBottom: 8 }}>🔍 Document Discovery</h1>
        <p style={{ color: '#8b949e', marginBottom: 24, fontSize: 14 }}>ค้นหาเอกสารด้วย AI-powered Search</p>

        {/* Search bar */}
        <form onSubmit={handleSearch} style={{ display: 'flex', gap: 10, marginBottom: 28 }}>
          <input
            type="text" value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="ค้นหาด้วยคีย์เวิร์ด, ชื่อลูกค้า, หรือเนื้อหาเอกสาร..."
            style={{
              flex: 1, padding: '12px 16px', borderRadius: 10, fontSize: 14,
              background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
              color: '#e6edf3', outline: 'none',
            }}
          />
          <button type="submit" disabled={loading} style={{
            padding: '12px 24px', borderRadius: 10, fontWeight: 600, fontSize: 14,
            background: 'linear-gradient(135deg,#2f81f7,#1a6fd4)',
            color: 'white', border: 'none', cursor: 'pointer',
          }}>
            {loading ? '⏳' : '🔍 ค้นหา'}
          </button>
        </form>

        {/* Filters */}
        <div style={{ display: 'flex', gap: 16, marginBottom: 24 }}>
          <select value={filterClass} onChange={e => setFilterClass(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', color: '#e6edf3', border: '1px solid rgba(255,255,255,0.1)', outline: 'none', fontSize: 13 }}>
            <option value="All" style={{ color: '#0d1117' }}>🏷️ All Classes</option>
            {Object.keys(CLASS_COLORS).map(cls => <option key={cls} value={cls} style={{ color: '#0d1117' }}>{cls}</option>)}
          </select>

          <select value={filterStatus} onChange={e => setFilterStatus(e.target.value)} style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(255,255,255,0.05)', color: '#e6edf3', border: '1px solid rgba(255,255,255,0.1)', outline: 'none', fontSize: 13 }}>
            <option value="All" style={{ color: '#0d1117' }}>🔄 All Statuses</option>
            {Object.entries(STATUS_MAP).map(([key, val]) => <option key={key} value={key} style={{ color: '#0d1117' }}>{val.label}</option>)}
          </select>
        </div>

        {/* Results */}
        {loading && <div style={{ color: '#8b949e', fontSize: 14 }}>⏳ กำลังค้นหา...</div>}

        {!loading && searched && results.length === 0 && (
          <div className="glass" style={{ padding: 32, textAlign: 'center', color: '#8b949e' }}>
            ไม่พบเอกสารที่ตรงกับคีย์เวิร์ด &quot;{query}&quot;
          </div>
        )}

        {(() => {
          const filteredResults = results.filter(doc => {
            if (filterClass !== 'All') {
              const dClass = (doc.document_class || '').trim().toLowerCase();
              const fClass = filterClass.trim().toLowerCase();
              if (dClass !== fClass) return false;
            }
            if (filterStatus !== 'All' && doc.status !== filterStatus) return false;
            return true;
          });

          if (!loading && filteredResults.length > 0) {
            return (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <div style={{ color: '#8b949e', fontSize: 13, marginBottom: 4 }}>พบ {filteredResults.length} ผลลัพธ์</div>
                {filteredResults.map(doc => {
              const classColor = CLASS_COLORS[doc.document_class || ''] || '#8b5cf6';
              const st = STATUS_MAP[doc.status] || { label: doc.status, color: '#8b949e' };
              return (
                <div key={doc.document_id} className="glass" style={{ padding: '20px 24px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                    <div style={{ flex: 1 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8, flexWrap: 'wrap' }}>
                        <span style={{ fontSize: 16 }}>📄</span>
                        <span style={{ fontWeight: 600, color: '#e6edf3' }}>{doc.filename}</span>
                        {doc.version > 1 && <span style={{ padding: '1px 6px', borderRadius: 4, fontSize: 10, background: 'rgba(47,129,247,0.15)', color: '#2f81f7' }}>v{doc.version}</span>}
                        {doc.document_class && (
                          <span style={{
                            padding: '2px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                            background: `${classColor}20`, color: classColor, border: `1px solid ${classColor}40`,
                          }}>{doc.document_class}</span>
                        )}
                        <span style={{
                          padding: '2px 10px', borderRadius: 20, fontSize: 11, fontWeight: 600,
                          background: `${st.color}20`, color: st.color, border: `1px solid ${st.color}40`,
                        }}>{st.label}</span>
                      </div>

                      {doc.customer_id && (
                        <div style={{ fontSize: 12, color: '#8b949e', marginBottom: 6 }}>
                          👤 Customer: {doc.customer_id}
                        </div>
                      )}

                      <div style={{ fontSize: 13, color: '#8b949e', marginBottom: doc.summary ? 10 : 0, lineHeight: 1.6 }}>
                        {doc.content?.slice(0, 200)}...
                      </div>

                      {doc.summary && (
                        <div style={{
                          padding: '10px 14px', borderRadius: 8, fontSize: 13, lineHeight: 1.7,
                          background: 'rgba(47,129,247,0.06)', border: '1px solid rgba(47,129,247,0.15)',
                          color: '#e6edf3', marginTop: 8,
                        }}>
                          <span style={{ color: '#2f81f7', fontWeight: 600, fontSize: 12 }}>🤖 AI Summary: </span>
                          {doc.summary}
                        </div>
                      )}

                      {doc.extracted_data && Object.keys(doc.extracted_data).length > 0 && (
                        <div style={{
                          display: 'flex', flexWrap: 'wrap', gap: '16px 24px', marginTop: 12,
                          padding: '12px 16px', borderRadius: 8, background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.08)'
                        }}>
                          {Object.entries(doc.extracted_data).map(([key, val]) => (
                            <div key={key} style={{ display: 'flex', flexDirection: 'column' }}>
                              <span style={{ fontSize: 11, color: '#8b949e', textTransform: 'uppercase', letterSpacing: 0.5 }}>{key}</span>
                              <span style={{ fontSize: 13, color: '#e6edf3', fontWeight: 500 }}>{String(val)}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Action buttons */}
                  <div style={{ display: 'flex', gap: 8, marginTop: 16, flexWrap: 'wrap' }}>
                    <button onClick={() => setAuditDocId(doc.document_id)} style={{
                      padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                      background: 'rgba(139,92,246,0.15)', border: '1px solid rgba(139,92,246,0.3)', color: '#8b5cf6',
                    }}>📋 Audit</button>

                    <button onClick={() => setVersionDocId(doc.document_id)} style={{
                      padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                      background: 'rgba(47,129,247,0.15)', border: '1px solid rgba(47,129,247,0.3)', color: '#2f81f7',
                    }}>📚 Versions</button>

                    <button
                      type="button"
                      onClick={() =>
                        void apiDownloadDocument(doc.document_id, doc.filename).catch((e: Error) =>
                          alert(e.message || 'ดาวน์โหลดไม่สำเร็จ')
                        )
                      }
                      style={{
                        padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                        background: 'rgba(16,185,129,0.15)', border: '1px solid rgba(16,185,129,0.3)', color: '#10b981',
                      }}
                    >
                      ⬇️ โหลด
                    </button>

                    {(doc.status === 'uploaded' || doc.status === 'rejected' || doc.status === 'indexed') && (
                      <button onClick={() => handleSubmitApproval(doc.document_id)} style={{
                        padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                        background: 'rgba(245,158,11,0.15)', border: '1px solid rgba(245,158,11,0.3)', color: '#f59e0b',
                      }}>🚀 ส่งอนุมัติ</button>
                    )}

                    {isAdmin && (
                      <button onClick={() => handleDelete(doc.document_id, doc.filename)} style={{
                        padding: '7px 14px', borderRadius: 7, fontSize: 12, fontWeight: 500, cursor: 'pointer',
                        background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444',
                      }}>🗑️ ลบ</button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
            );
          } else if (!loading && searched && results.length > 0 && filteredResults.length === 0) {
            return (
              <div className="glass" style={{ padding: 32, textAlign: 'center', color: '#8b949e' }}>
                ไม่พบเอกสารที่ตรงกับฟิลเตอร์ที่เลือก
              </div>
            );
          }
          return null;
        })()}

        {/* Modals */}
        {auditDocId !== null && (
          <AuditModal documentId={auditDocId} onClose={() => setAuditDocId(null)} />
        )}
        {versionDocId !== null && (
          <VersionHistoryModal documentId={versionDocId} onClose={() => setVersionDocId(null)} />
        )}
      </div>
    </AppLayout>
  );
}
