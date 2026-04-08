const API_BASE = 'http://localhost:8000';

function getToken(): string {
  return localStorage.getItem('dms_token') || '';
}

function authHeaders(): HeadersInit {
  const t = getToken();
  if (!t) return {};
  return { Authorization: `Bearer ${t}` };
}

async function throwIfUnauthorized(res: Response) {
  if (res.status !== 401) return;
  try {
    localStorage.removeItem('dms_token');
  } catch {
    /* ignore */
  }
  throw new Error('Session expired. Please login again.');
}

// ── Auth ─────────────────────────────────────────────────────────────────────
export async function apiLogin(username: string, password: string) {
  const fd = new FormData();
  fd.append('username', username);
  fd.append('password', password);
  const res = await fetch(`${API_BASE}/token`, { method: 'POST', body: fd });
  if (!res.ok) throw new Error('Invalid credentials');
  return res.json();
}

export async function apiGetMe() {
  const res = await fetch(`${API_BASE}/users/me`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Unauthorized');
  return res.json();
}

export async function apiLogout() {
  const res = await fetch(`${API_BASE}/logout`, { method: 'POST', headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Logout failed');
  return res.json();
}

// ── Users ────────────────────────────────────────────────────────────────────
export async function apiListUsers() {
  const res = await fetch(`${API_BASE}/users/`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch users');
  return res.json();
}

export async function apiCreateUser(username: string, password: string, role: string) {
  const res = await fetch(`${API_BASE}/users/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders() },
    body: JSON.stringify({ username, password, role }),
  });
  await throwIfUnauthorized(res);
  if (!res.ok) {
    const err = await res.json();
    throw new Error(err.detail || 'Failed to create user');
  }
  return res.json();
}

// ── Upload ───────────────────────────────────────────────────────────────────
export async function apiUploadDocument(file: File, customerId?: string, retentionDays?: number) {
  const fd = new FormData();
  fd.append('file', file);
  if (customerId) fd.append('customer_id', customerId);
  if (retentionDays) fd.append('retention_days', String(retentionDays));
  const res = await fetch(`${API_BASE}/upload/`, { method: 'POST', headers: authHeaders(), body: fd });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Upload failed'); }
  return res.json();
}

// ── Search ───────────────────────────────────────────────────────────────────
export async function apiSearch(query: string) {
  const res = await fetch(`${API_BASE}/search/?q=${encodeURIComponent(query)}`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Search failed');
  return res.json();
}

// ── Download (authenticated; do not put tokens in query strings) ────────────
export async function apiDownloadDocument(documentId: number, fallbackFilename = 'document') {
  const res = await fetch(`${API_BASE}/documents/${documentId}/download`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) {
    let detail = 'Download failed';
    try {
      const e = await res.json();
      if (e.detail) detail = typeof e.detail === 'string' ? e.detail : JSON.stringify(e.detail);
    } catch {
      /* ignore */
    }
    throw new Error(detail);
  }
  const blob = await res.blob();
  const cd = res.headers.get('Content-Disposition');
  let filename = fallbackFilename;
  if (cd) {
    const star = /filename\*=UTF-8''([^;]+)/i.exec(cd);
    const quoted = /filename="([^"]+)"/i.exec(cd);
    const plain = /filename=([^;\s]+)/i.exec(cd);
    const raw = (star?.[1] || quoted?.[1] || plain?.[1] || '').trim();
    if (raw) {
      try {
        filename = decodeURIComponent(raw.replace(/^"|"$/g, ''));
      } catch {
        filename = raw.replace(/^"|"$/g, '');
      }
    }
  }
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// ── Delete ───────────────────────────────────────────────────────────────────
export async function apiDeleteDocument(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}`, { method: 'DELETE', headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Delete failed');
  return res.json();
}

// ── Audit Trail ───────────────────────────────────────────────────────────────
export async function apiGetAuditTrail(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}/audit`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch audit trail');
  return res.json();
}

export async function apiExportAuditCSV() {
  const res = await fetch(`${API_BASE}/audit/export`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to export audit logs');
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = 'audit_export.csv';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.URL.revokeObjectURL(url);
}

// ── Dashboard ─────────────────────────────────────────────────────────────────
export async function apiGetDashboardStats() {
  const res = await fetch(`${API_BASE}/dashboard/stats`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch stats');
  return res.json();
}

// ── Phase 5: Lifecycle ────────────────────────────────────────────────────────
export async function apiUploadNewVersion(documentId: number, file: File) {
  const fd = new FormData();
  fd.append('file', file);
  const res = await fetch(`${API_BASE}/documents/${documentId}/new-version`, { method: 'POST', headers: authHeaders(), body: fd });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Upload failed'); }
  return res.json();
}

export async function apiGetDocumentVersions(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}/versions`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch versions');
  return res.json();
}

export async function apiGetExpiringDocuments(days = 30) {
  const res = await fetch(`${API_BASE}/documents/expiring?days=${days}`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch expiring docs');
  return res.json();
}

export async function apiGetArchivedDocuments() {
  const res = await fetch(`${API_BASE}/documents/archived`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch archived docs');
  return res.json();
}

export async function apiArchiveDocument(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}/archive`, { method: 'POST', headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Archive failed'); }
  return res.json();
}

export async function apiRestoreDocument(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}/restore`, { method: 'POST', headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Restore failed'); }
  return res.json();
}

// ── Phase 6: Approvals ───────────────────────────────────────────────────────

export async function apiSubmitApproval(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}/submit-approval`, { method: 'POST', headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Submit failed'); }
  return res.json();
}

export async function apiGetPendingApprovals() {
  const res = await fetch(`${API_BASE}/approvals/pending`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch pending approvals');
  return res.json();
}

export async function apiGetApprovalHistory() {
  const res = await fetch(`${API_BASE}/approvals/history`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch approval history');
  return res.json();
}

export async function apiPostCheck(approvalId: number, decision: 'approve' | 'reject', comment?: string) {
  const res = await fetch(`${API_BASE}/approvals/${approvalId}/check`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, comment })
  });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Check failed'); }
  return res.json();
}

export async function apiPostApprove(approvalId: number, decision: 'approve' | 'reject', comment?: string) {
  const res = await fetch(`${API_BASE}/approvals/${approvalId}/approve`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, comment })
  });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Approval failed'); }
  return res.json();
}

// ── Phase 8: Dynamic Workflows ─────────────────────────────────────────────

export async function apiListWorkflows() {
  const res = await fetch(`${API_BASE}/admin/workflows/`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch workflows');
  return res.json();
}

export async function apiSaveWorkflow(rule: any) {
  const res = await fetch(`${API_BASE}/admin/workflows/`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify(rule)
  });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Failed to save workflow'); }
  return res.json();
}

export async function apiDeleteWorkflow(ruleId: number) {
  const res = await fetch(`${API_BASE}/admin/workflows/${ruleId}`, { method: 'DELETE', headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to delete workflow');
  return res.json();
}

export async function apiPostWorkflowAction(approvalId: number, decision: 'approve' | 'reject', comment?: string) {
  const res = await fetch(`${API_BASE}/approvals/${approvalId}/action`, {
    method: 'POST',
    headers: { ...authHeaders(), 'Content-Type': 'application/json' },
    body: JSON.stringify({ decision, comment })
  });
  await throwIfUnauthorized(res);
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || 'Action failed'); }
  return res.json();
}

export async function apiGetDocumentApproval(documentId: number) {
  const res = await fetch(`${API_BASE}/documents/${documentId}/approval`, { headers: authHeaders() });
  await throwIfUnauthorized(res);
  if (!res.ok) throw new Error('Failed to fetch document approval');
  return res.json();
}
