'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/context/AuthContext';
import Sidebar from './Sidebar';

export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { token, isLoading, isInitialized } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (isInitialized && !isLoading && !token) {
      router.push('/login');
    }
  }, [token, isLoading, isInitialized, router]);

  if (isLoading) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#0d1117' }}>
        <div style={{ color: '#8b949e', fontSize: 14 }}>⏳ กำลังโหลด...</div>
      </div>
    );
  }

  if (!token) return null;

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#0d1117' }}>
      <Sidebar />
      <main style={{ flex: 1, marginLeft: 240, padding: '32px', overflowY: 'auto' }}>
        {children}
      </main>
    </div>
  );
}
