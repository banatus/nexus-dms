'use client';

import { useEffect, useState, useRef } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiUploadDocument } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';

const RETENTION_OPTIONS = [
  { label: 'ไม่กำหนด', value: 0 },
  { label: '30 วัน', value: 30 },
  { label: '90 วัน', value: 90 },
  { label: '1 ปี (365 วัน)', value: 365 },
  { label: '3 ปี', value: 1095 },
  { label: '7 ปี (กฎหมายธนาคาร)', value: 2555 },
];

interface UploadItem {
  file: File;
  status: 'pending' | 'uploading' | 'done' | 'error';
  msg?: string;
}

export default function IngestionPage() {
  const { user } = useAuth();
  const [dragOver, setDragOver] = useState(false);
  const [customerId, setCustomerId] = useState('');
  const [retentionDays, setRetentionDays] = useState(0);
  const [items, setItems] = useState<UploadItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: FileList | File[]) => {
    const arr = Array.from(files);
    setItems(prev => [...prev, ...arr.map(f => ({ file: f, status: 'pending' as const }))]);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault(); setDragOver(false);
    addFiles(e.dataTransfer.files);
  };

  const uploadAll = async () => {
    for (let i = 0; i < items.length; i++) {
      if (items[i].status !== 'pending') continue;
      setItems(prev => prev.map((it, idx) => idx === i ? { ...it, status: 'uploading' } : it));
      try {
        await apiUploadDocument(items[i].file, customerId || undefined, retentionDays || undefined);
        setItems(prev => prev.map((it, idx) => idx === i ? { ...it, status: 'done', msg: 'อัปโหลดสำเร็จ ✅' } : it));
      } catch (e: unknown) {
        const msg = e instanceof Error ? e.message : 'error';
        setItems(prev => prev.map((it, idx) => idx === i ? { ...it, status: 'error', msg: `❌ ${msg}` } : it));
      }
    }
  };

  const hasPending = items.some(it => it.status === 'pending');

  const inputStyle = {
    padding: '10px 14px', borderRadius: 8, fontSize: 15,
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#e6edf3', outline: 'none', width: '100%',
  };

  return (
    <AppLayout>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: '#e6edf3', marginBottom: 6 }}>📤 Document Ingestion</h1>
        <p style={{ color: '#8b949e', marginBottom: 26, fontSize: 15 }}>อัปโหลดเอกสารเข้าสู่ระบบ DMS</p>

        <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* Options panel */}
          <div className="glass" style={{ minWidth: 260, flex: '0 0 280px', padding: '20px 22px' }}>
            <h2 style={{ fontSize: 15, fontWeight: 600, color: '#e6edf3', marginBottom: 16 }}>⚙️ ตั้งค่า</h2>
            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 13, color: '#8b949e', display: 'block', marginBottom: 6 }}>👤 Customer ID (ไม่บังคับ)</label>
              <input type="text" value={customerId} onChange={e => setCustomerId(e.target.value)}
                placeholder="เช่น CUS-001..." style={inputStyle} />
            </div>
            <div style={{ marginBottom: 20 }}>
              <label style={{ fontSize: 13, color: '#8b949e', display: 'block', marginBottom: 6 }}>⏰ อายุการเก็บรักษา</label>
              <select value={retentionDays} onChange={e => setRetentionDays(Number(e.target.value))} style={inputStyle}>
                {RETENTION_OPTIONS.map(o => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </div>
            {hasPending && (
              <button onClick={uploadAll} style={{
                width: '100%', padding: '12px', borderRadius: 8, fontWeight: 700, fontSize: 15,
                background: 'linear-gradient(135deg,#2f81f7,#1a6fd4)', color: 'white', border: 'none', cursor: 'pointer',
              }}>
                🚀 อัปโหลดทั้งหมด ({items.filter(i => i.status === 'pending').length} ไฟล์)
              </button>
            )}
          </div>

          {/* Drop zone + file list */}
          <div style={{ flex: 1, minWidth: 300 }}>
            {/* Drop zone */}
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
              style={{
                border: `2px dashed ${dragOver ? '#2f81f7' : 'rgba(255,255,255,0.15)'}`,
                borderRadius: 14, padding: '36px 20px', textAlign: 'center', cursor: 'pointer',
                background: dragOver ? 'rgba(47,129,247,0.06)' : 'rgba(255,255,255,0.02)',
                transition: 'all 0.2s', marginBottom: 16,
              }}
            >
              <div style={{ fontSize: 36, marginBottom: 10 }}>📂</div>
              <div style={{ color: '#e6edf3', fontWeight: 600, marginBottom: 6 }}>ลากไฟล์มาวางที่นี่</div>
              <div style={{ color: '#8b949e', fontSize: 13 }}>หรือคลิกเพื่อเลือกไฟล์ (รองรับหลายไฟล์)</div>
              <div style={{ color: '#8b949e', fontSize: 12, marginTop: 8 }}>PDF, PNG, JPEG, TIFF</div>
              <input ref={fileInputRef} type="file" multiple accept=".pdf,.png,.jpg,.jpeg,.tiff"
                style={{ display: 'none' }} onChange={e => e.target.files && addFiles(e.target.files)} />
            </div>

            {/* File list */}
            {items.length > 0 && (
              <div className="glass" style={{ overflow: 'hidden' }}>
                <div style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 14, fontWeight: 600, color: '#e6edf3' }}>
                  📋 ไฟล์ที่เลือก ({items.length})
                </div>
                {items.map((item, i) => (
                  <div key={i} style={{ padding: '12px 16px', borderBottom: '1px solid rgba(255,255,255,0.04)', display: 'flex', alignItems: 'center', gap: 12 }}>
                    <div style={{ fontSize: 18 }}>
                      {item.status === 'done' ? '✅' : item.status === 'error' ? '❌' : item.status === 'uploading' ? '⏳' : '📄'}
                    </div>
                    <div style={{ flex: 1 }}>
                      <div style={{ fontSize: 13, color: '#e6edf3', fontWeight: 500 }}>{item.file.name}</div>
                      <div style={{ fontSize: 11, color: '#8b949e' }}>{(item.file.size / 1024).toFixed(1)} KB</div>
                    </div>
                    {item.msg && <div style={{ fontSize: 12, color: item.status === 'done' ? '#10b981' : '#ef4444' }}>{item.msg}</div>}
                    {item.status === 'pending' && (
                      <button onClick={() => setItems(prev => prev.filter((_, idx) => idx !== i))}
                        style={{ background: 'none', border: 'none', color: '#8b949e', cursor: 'pointer', fontSize: 16 }}>✕</button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </AppLayout>
  );
}
