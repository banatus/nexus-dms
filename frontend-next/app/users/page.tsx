'use client';

import { useEffect, useState } from 'react';
import AppLayout from '@/components/AppLayout';
import { apiListUsers, apiCreateUser } from '@/lib/api';
import { useAuth } from '@/context/AuthContext';
import { useRouter } from 'next/navigation';

interface User { id: number; username: string; role: string; created_at: string; }

async function apiDeleteUser(userId: number) {
  const token = localStorage.getItem('dms_token') || '';
  const res = await fetch(`http://localhost:8000/users/${userId}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Delete failed'); }
  return res.json();
}

async function apiChangePassword(userId: number, newPassword: string) {
  const token = localStorage.getItem('dms_token') || '';
  const res = await fetch(`http://localhost:8000/users/${userId}/password`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ new_password: newPassword }),
  });
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed'); }
  return res.json();
}

export default function UsersPage() {
  const { isAdmin } = useAuth();
  const router = useRouter();
  const [users, setUsers] = useState<User[]>([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState({ username: '', password: '', role: 'staff' });
  const [creating, setCreating] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  // Password change modal state
  const [pwdModal, setPwdModal] = useState<{ userId: number; username: string } | null>(null);
  const [newPwd, setNewPwd] = useState('');
  const [pwdStatus, setPwdStatus] = useState<{ type: 'success' | 'error'; msg: string } | null>(null);

  useEffect(() => {
    if (!isAdmin) { router.push('/dashboard'); return; }
    loadUsers();
  }, [isAdmin]);

  const loadUsers = async () => {
    setLoading(true);
    try { setUsers(await apiListUsers()); }
    catch (e) { console.error(e); }
    finally { setLoading(false); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault(); setCreating(true); setStatusMsg(null);
    try {
      await apiCreateUser(form.username, form.password, form.role);
      setStatusMsg({ type: 'success', msg: `สร้างผู้ใช้ "${form.username}" สำเร็จ!` });
      setForm({ username: '', password: '', role: 'staff' });
      loadUsers();
    } catch (e: unknown) {
      setStatusMsg({ type: 'error', msg: e instanceof Error ? e.message : 'เกิดข้อผิดพลาด' });
    } finally { setCreating(false); }
  };

  const handleDelete = async (user: User) => {
    if (!confirm(`ต้องการลบผู้ใช้ "${user.username}" ใช่หรือไม่?`)) return;
    try { await apiDeleteUser(user.id); loadUsers(); }
    catch (e: unknown) { alert(e instanceof Error ? e.message : 'ลบไม่สำเร็จ'); }
  };

  const handleChangePassword = async () => {
    if (!pwdModal || !newPwd) return;
    setPwdStatus(null);
    try {
      await apiChangePassword(pwdModal.userId, newPwd);
      setPwdStatus({ type: 'success', msg: 'เปลี่ยนรหัสผ่านสำเร็จ!' });
      setNewPwd('');
      setTimeout(() => { setPwdModal(null); setPwdStatus(null); }, 1500);
    } catch (e: unknown) {
      setPwdStatus({ type: 'error', msg: e instanceof Error ? e.message : 'เกิดข้อผิดพลาด' });
    }
  };

  const inputStyle = {
    padding: '9px 12px', borderRadius: 8, fontSize: 14,
    background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.1)',
    color: '#e6edf3', outline: 'none', width: '100%',
  };

  return (
    <AppLayout>
      <div>
        <h1 style={{ fontSize: 26, fontWeight: 700, color: '#e6edf3', marginBottom: 8 }}>👥 User Management</h1>
        <p style={{ color: '#8b949e', marginBottom: 28, fontSize: 16 }}>จัดการบัญชีผู้ใช้งาน (Admin เท่านั้น)</p>

        <div style={{ display: 'flex', gap: 24, flexWrap: 'wrap', alignItems: 'flex-start' }}>
          {/* Create user form */}
          <div className="glass p-6" style={{ minWidth: 280, flex: '0 0 300px' }}>
            <h2 style={{ fontSize: 17, fontWeight: 600, color: '#e6edf3', marginBottom: 16 }}>➕ สร้างผู้ใช้ใหม่</h2>
            <form onSubmit={handleCreate} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <input type="text" placeholder="Username" required value={form.username}
                onChange={e => setForm({ ...form, username: e.target.value })} style={inputStyle} />
              <input type="password" placeholder="Password" required value={form.password}
                onChange={e => setForm({ ...form, password: e.target.value })} style={inputStyle} />
              <select value={form.role} onChange={e => setForm({ ...form, role: e.target.value })} style={inputStyle}>
                <option value="staff">👤 Staff</option>
                <option value="admin">⭐ Admin</option>
              </select>
              <button type="submit" disabled={creating} style={{
                padding: '10px', borderRadius: 8, fontWeight: 600, fontSize: 14,
                background: 'linear-gradient(135deg,#2f81f7,#1a6fd4)', color: 'white', border: 'none', cursor: 'pointer',
              }}>
                {creating ? '⏳...' : '➕ สร้างบัญชี'}
              </button>
              {statusMsg && (
                <div style={{ padding: '8px 12px', borderRadius: 8, fontSize: 13,
                  background: statusMsg.type === 'success' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                  border: `1px solid ${statusMsg.type === 'success' ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                  color: statusMsg.type === 'success' ? '#10b981' : '#ef4444' }}>
                  {statusMsg.msg}
                </div>
              )}
            </form>
          </div>

          {/* Users list */}
          <div className="glass" style={{ flex: 1, minWidth: 300, overflowX: 'auto' }}>
            <div style={{ padding: '16px 20px', borderBottom: '1px solid rgba(255,255,255,0.06)', fontSize: 17, fontWeight: 600, color: '#e6edf3' }}>
              📋 รายชื่อผู้ใช้ ({users.length})
            </div>
            {loading ? (
              <div style={{ padding: 20, color: '#8b949e', fontSize: 15 }}>⏳ กำลังโหลด...</div>
            ) : (
              <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                <thead>
                  <tr style={{ background: 'rgba(255,255,255,0.03)' }}>
                    {['ID', 'Username', 'Role', 'สร้างเมื่อ', 'จัดการ'].map(h => (
                      <th key={h} style={{ padding: '10px 16px', textAlign: 'left', fontSize: 14, color: '#8b949e', fontWeight: 600 }}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {users.map(u => (
                    <tr key={u.id} style={{ borderTop: '1px solid rgba(255,255,255,0.04)' }}>
                      <td style={{ padding: '12px 16px', fontSize: 14, color: '#8b949e' }}>{u.id}</td>
                      <td style={{ padding: '12px 16px', fontSize: 15, color: '#e6edf3', fontWeight: 500 }}>{u.username}</td>
                      <td style={{ padding: '12px 16px' }}>
                        <span style={{
                          padding: '3px 10px', borderRadius: 20, fontSize: 13, fontWeight: 600,
                          background: u.role === 'admin' ? 'rgba(245,158,11,0.15)' : 'rgba(139,92,246,0.15)',
                          color: u.role === 'admin' ? '#f59e0b' : '#8b5cf6',
                        }}>
                          {u.role === 'admin' ? '⭐ Admin' : '👤 Staff'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 16px', fontSize: 13, color: '#8b949e' }}>
                        {new Date(u.created_at).toLocaleDateString('th-TH')}
                      </td>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', gap: 6 }}>
                          {/* Change password */}
                          <button onClick={() => { setPwdModal({ userId: u.id, username: u.username }); setNewPwd(''); setPwdStatus(null); }}
                            style={{ padding: '5px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                              background: 'rgba(47,129,247,0.15)', border: '1px solid rgba(47,129,247,0.3)', color: '#2f81f7' }}>
                            🔑 รหัสผ่าน
                          </button>
                          {/* Delete — protect default admin */}
                          {u.username !== 'admin' && (
                            <button onClick={() => handleDelete(u)}
                              style={{ padding: '5px 10px', borderRadius: 6, fontSize: 12, cursor: 'pointer',
                                background: 'rgba(239,68,68,0.15)', border: '1px solid rgba(239,68,68,0.3)', color: '#ef4444' }}>
                              🗑️ ลบ
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Change Password Modal */}
      {pwdModal && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 9999, background: 'rgba(0,0,0,0.7)',
          backdropFilter: 'blur(4px)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={e => { if (e.target === e.currentTarget) setPwdModal(null); }}>
          <div className="glass" style={{ width: 360, padding: 28, borderRadius: 16 }}>
            <h2 style={{ fontSize: 17, fontWeight: 700, color: '#e6edf3', marginBottom: 6 }}>🔑 เปลี่ยนรหัสผ่าน</h2>
            <p style={{ fontSize: 14, color: '#8b949e', marginBottom: 20 }}>ผู้ใช้: <strong style={{ color: '#2f81f7' }}>{pwdModal.username}</strong></p>
            <input type="password" placeholder="รหัสผ่านใหม่..." value={newPwd}
              onChange={e => setNewPwd(e.target.value)}
              style={{ ...inputStyle, marginBottom: 12 }} />
            {pwdStatus && (
              <div style={{ padding: '8px 12px', borderRadius: 8, fontSize: 13, marginBottom: 12,
                background: pwdStatus.type === 'success' ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
                border: `1px solid ${pwdStatus.type === 'success' ? 'rgba(16,185,129,0.3)' : 'rgba(239,68,68,0.3)'}`,
                color: pwdStatus.type === 'success' ? '#10b981' : '#ef4444' }}>
                {pwdStatus.msg}
              </div>
            )}
            <div style={{ display: 'flex', gap: 10 }}>
              <button onClick={handleChangePassword} style={{
                flex: 1, padding: '10px', borderRadius: 8, fontWeight: 600, fontSize: 14,
                background: 'linear-gradient(135deg,#2f81f7,#1a6fd4)', color: 'white', border: 'none', cursor: 'pointer',
              }}>✅ บันทึก</button>
              <button onClick={() => setPwdModal(null)} style={{
                flex: 1, padding: '10px', borderRadius: 8, fontWeight: 600, fontSize: 14,
                background: 'rgba(255,255,255,0.07)', color: '#8b949e', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer',
              }}>ยกเลิก</button>
            </div>
          </div>
        </div>
      )}
    </AppLayout>
  );
}
