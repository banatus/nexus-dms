'use client';

import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { useRouter } from 'next/navigation';

import { apiLogout } from '@/lib/api';

const API_BASE = 'http://localhost:8000';

interface User {
  id: number;
  username: string;
  role: string;
  created_at: string;
}

interface AuthContextType {
  user: User | null;
  token: string | null;
  login: (username: string, password: string) => Promise<void>;
  logout: () => void;
  isAdmin: boolean;
  isLoading: boolean;
  isInitialized: boolean;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isInitialized, setIsInitialized] = useState(false);
  const router = useRouter();

  useEffect(() => {
    const savedToken = localStorage.getItem('dms_token');
    if (savedToken) {
      setToken(savedToken);
      fetchCurrentUser(savedToken);
    } else {
      setIsLoading(false);
      setIsInitialized(true);
    }
  }, []);

  const fetchCurrentUser = async (tkn: string) => {
    try {
      const res = await fetch(`${API_BASE}/users/me`, {
        headers: { Authorization: `Bearer ${tkn}` },
      });
      if (!res.ok) throw new Error('Invalid token');
      const userData = await res.json();
      setUser(userData);
    } catch {
      localStorage.removeItem('dms_token');
      setToken(null);
      // router.push('/login'); // We will handle redirect in Layout/Pages to avoid loops
    } finally {
      setIsLoading(false);
      setIsInitialized(true);
    }
  };

  const login = async (username: string, password: string) => {
    const formData = new FormData();
    formData.append('username', username);
    formData.append('password', password);

    const res = await fetch(`${API_BASE}/token`, { method: 'POST', body: formData });
    if (!res.ok) throw new Error('Invalid credentials');

    const data = await res.json();
    localStorage.setItem('dms_token', data.access_token);
    setToken(data.access_token);
    await fetchCurrentUser(data.access_token);
    router.push('/dashboard');
  };

  const logout = () => {
    void apiLogout().catch(() => {});
    localStorage.removeItem('dms_token');
    setToken(null);
    setUser(null);
    router.push('/login');
  };

  return (
    <AuthContext.Provider value={{ user, token, login, logout, isAdmin: user?.role === 'admin', isLoading, isInitialized }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used within AuthProvider');
  return ctx;
}
