'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';

const navItems = [
  { href: '/dashboard', label: 'Dashboard', emoji: '📊' },
  { href: '/ingestion', label: 'Ingestion', emoji: '📤' },
  { href: '/discovery', label: 'Discovery', emoji: '🔍' },
  { href: '/approvals', label: 'Approvals', emoji: '✅' },
  { href: '/lifecycle', label: 'Lifecycle', emoji: '🕐' },
  { href: '/admin/workflows', label: 'Workflows', emoji: '⚙️', adminOnly: true },
  { href: '/users', label: 'Users', emoji: '👥', adminOnly: true },
];

export default function Sidebar() {
  const pathname = usePathname();
  const { user, logout, isAdmin } = useAuth();

  const initials = user?.username?.slice(0, 2).toUpperCase() || 'US';

  return (
    <aside style={{
      width: 240,
      height: 'calc(100vh / 1.4)',
      background: 'rgba(13,17,23,0.95)',
      borderRight: '1px solid rgba(255,255,255,0.06)',
      display: 'flex', flexDirection: 'column',
      position: 'fixed', top: 0, left: 0, zIndex: 50,
      overflowY: 'auto',
    }}>
      {/* Logo */}
      <div style={{ padding: '28px 20px 20px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <div style={{
            width: 36, height: 36, borderRadius: 10,
            background: 'linear-gradient(135deg, #2f81f7, #10b981)',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            fontSize: 18,
          }}>📑</div>
          <div>
            <div style={{ fontWeight: 700, fontSize: 15, color: '#e6edf3' }}>NexusDMS</div>
            <div style={{ fontSize: 10, color: '#8b949e' }}>Banking DMS</div>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav style={{ flex: 1, padding: '8px 12px' }}>
        {navItems
          .filter(item => !item.adminOnly || isAdmin)
          .map(item => {
            const active = pathname === item.href;
            return (
              <Link key={item.href} href={item.href} style={{ textDecoration: 'none' }}>
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 10,
                  padding: '10px 12px', borderRadius: 8, marginBottom: 4,
                  background: active ? 'rgba(47,129,247,0.15)' : 'transparent',
                  border: active ? '1px solid rgba(47,129,247,0.3)' : '1px solid transparent',
                  color: active ? '#2f81f7' : '#8b949e',
                  fontSize: 14, fontWeight: active ? 600 : 400,
                  transition: 'all 0.2s',
                  cursor: 'pointer',
                }}>
                  <span style={{ fontSize: 16 }}>{item.emoji}</span>
                  {item.label}
                </div>
              </Link>
            );
          })}
      </nav>

      {/* User Profile + Logout */}
      <div style={{ padding: '16px 12px', borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
          <img
            src={`https://ui-avatars.com/api/?name=${encodeURIComponent(user?.username || 'US')}&background=1f2937&color=fff&size=128`}
            alt="avatar"
            style={{ width: 34, height: 34, borderRadius: '50%' }}
          />
          <div>
            <div style={{ fontSize: 13, fontWeight: 600, color: '#e6edf3' }}>{user?.username}</div>
            <div style={{ fontSize: 11, color: isAdmin ? '#f59e0b' : '#8b949e', textTransform: 'capitalize' }}>
              {isAdmin ? '⭐ Admin' : '👤 Staff'}
            </div>
          </div>
        </div>
        <button
          onClick={logout}
          style={{
            width: '100%', padding: '8px', borderRadius: 8,
            background: 'rgba(239,68,68,0.1)',
            border: '1px solid rgba(239,68,68,0.2)',
            color: '#ef4444', fontSize: 13, cursor: 'pointer',
          }}
        >
          🚪 ออกจากระบบ
        </button>
      </div>
    </aside>
  );
}
