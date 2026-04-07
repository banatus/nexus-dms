'use client';

import { useEffect, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiGetDashboardStats, apiExportAuditCSV } from '@/lib/api';
import { Doughnut } from 'react-chartjs-2';
import { Chart as ChartJS, ArcElement, Tooltip, Legend } from 'chart.js';

ChartJS.register(ArcElement, Tooltip, Legend);

interface AuditEntry { id: number; document_id: number; action: string; actor: string; timestamp: string; }
interface Stats { total_documents: number; total_storage_mb: number; class_distribution: Record<string, number>; recent_activity: AuditEntry[]; }

const PALETTE = ['#2f81f7','#10b981','#f59e0b','#ef4444','#8b5cf6','#06b6d4','#ec4899','#a3e635','#fb923c'];

function StatCard({ emoji, label, value, color }: { emoji: string; label: string; value: string; color: string }) {
  return (
    <div className="glass" style={{ flex: 1, minWidth: 140, padding: '14px 18px', display: 'flex', alignItems: 'center', gap: 14 }}>
      <div style={{ fontSize: 28, lineHeight: 1 }}>{emoji}</div>
      <div>
        <div style={{ fontSize: 26, fontWeight: 700, color, lineHeight: 1.1 }}>{value}</div>
        <div style={{ fontSize: 12, color: '#8b949e', marginTop: 3, fontWeight: 500 }}>{label}</div>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [exporting, setExporting] = useState(false);

  useEffect(() => {
    apiGetDashboardStats().then(setStats).catch(console.error).finally(() => setLoading(false));
  }, []);

  const handleExportCSV = async () => {
    try {
      setExporting(true);
      await apiExportAuditCSV();
    } catch (err: any) {
      alert(err.message || 'Failed to export CSV');
    } finally {
      setExporting(false);
    }
  };

  const labels = stats ? Object.keys(stats.class_distribution) : [];
  const values = stats ? Object.values(stats.class_distribution) : [];

  const chartData = {
    labels,
    datasets: [{
      data: values,
      backgroundColor: PALETTE,
      borderWidth: 2,
      borderColor: '#161b22',
    }],
  };

  const storageStr = stats
    ? stats.total_storage_mb > 1000
      ? `${(stats.total_storage_mb / 1024).toFixed(2)} GB`
      : `${stats.total_storage_mb.toFixed(2)} MB`
    : '—';

  return (
    <AppLayout>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: '#e6edf3', marginBottom: 4 }}>📊 Dashboard</h1>
        <p style={{ color: '#8b949e', marginBottom: 24, fontSize: 15 }}>ภาพรวมระบบจัดการเอกสาร</p>

        {loading ? (
          <div style={{ color: '#8b949e' }}>⏳ กำลังโหลด...</div>
        ) : (
          <>
            {/* Stat cards */}
            <div style={{ display: 'flex', gap: 12, marginBottom: 16, flexWrap: 'wrap' }}>
              <StatCard emoji="📄" label="Total Documents" value={String(stats?.total_documents ?? 0)} color="#2f81f7" />
              <StatCard emoji="💾" label="Storage Used" value={storageStr} color="#10b981" />
              <StatCard emoji="🤖" label="AI Categories" value={String(labels.length)} color="#f59e0b" />
            </div>

            {/* Bottom row: Chart (wider) + Activity (compact) */}
            <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap', alignItems: 'flex-start' }}>

              {/* AI Classification Chart */}
              <div className="glass" style={{ flex: 3, minWidth: 360, padding: '20px 24px' }}>
                <h2 style={{ fontSize: 16, fontWeight: 600, color: '#e6edf3', marginBottom: 16 }}>
                  🤖 AI Document Classification
                </h2>
                {labels.length > 0 ? (
                  <div style={{ display: 'flex', gap: 24, alignItems: 'center' }}>
                    <div style={{ width: 200, flexShrink: 0 }}>
                      <Doughnut
                        data={chartData}
                        options={{
                          plugins: { legend: { display: false } },
                          cutout: '65%',
                        }}
                      />
                    </div>
                    <div style={{ flex: 1 }}>
                      {labels.map((label, i) => (
                        <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                          <div style={{ width: 12, height: 12, borderRadius: 3, background: PALETTE[i % PALETTE.length], flexShrink: 0 }} />
                          <div style={{ fontSize: 13, color: '#e6edf3', lineHeight: 1.3 }}>{label}</div>
                          <div style={{ marginLeft: 'auto', fontSize: 13, fontWeight: 600, color: PALETTE[i % PALETTE.length] }}>
                            {values[i]}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ) : (
                  <div style={{ color: '#8b949e', fontSize: 14 }}>ยังไม่มีข้อมูลการจำแนกประเภท</div>
                )}
              </div>

              {/* Recent Activity */}
              <div className="glass" style={{ flex: 2, minWidth: 260, padding: '20px 24px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <h2 style={{ fontSize: 16, fontWeight: 600, color: '#e6edf3' }}>
                    ⚡ Recent Activity
                  </h2>
                  <button
                    onClick={handleExportCSV}
                    disabled={exporting}
                    style={{
                      background: 'rgba(255,255,255,0.08)', border: '1px solid rgba(255,255,255,0.15)',
                      color: exporting ? '#8b949e' : '#e6edf3', padding: '4px 10px', borderRadius: 4,
                      fontSize: 12, cursor: exporting ? 'not-allowed' : 'pointer', display: 'flex', gap: 4, alignItems: 'center'
                    }}
                  >
                    {exporting ? '⏳ Exporting...' : '📥 Export CSV'}
                  </button>
                </div>
                {stats?.recent_activity && stats.recent_activity.length > 0 ? (
                  <div>
                    {stats.recent_activity.slice(0, 8).map(entry => (
                      <div key={entry.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 10, paddingBottom: 12, marginBottom: 12, borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
                        <div style={{ width: 8, height: 8, borderRadius: '50%', background: '#2f81f7', marginTop: 5, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, color: '#e6edf3', fontWeight: 500 }}>
                            {entry.action.replace(/_/g, ' ')}
                          </div>
                          <div style={{ fontSize: 11, color: '#8b949e', marginTop: 2 }}>
                            {new Date(entry.timestamp).toLocaleString('th-TH')}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ color: '#8b949e', fontSize: 13 }}>No activity yet</div>
                )}
              </div>

            </div>
          </>
        )}
      </div>
    </AppLayout>
  );
}
