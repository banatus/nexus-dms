const API_BASE_URL = 'http://localhost:8000';
const token = localStorage.getItem('dms_token');
let currentUserRole = 'staff';

if (!token) {
    window.location.href = 'login.html';
}

// Add headers helper
const authHeaders = {
    'Authorization': `Bearer ${token}`
};

let classChartInstance = null;

document.addEventListener('DOMContentLoaded', async () => {
    // 1. Verify User and Role
    try {
        const userRes = await fetch(`${API_BASE_URL}/users/me`, {
            headers: authHeaders
        });
        if (!userRes.ok) throw new Error('Invalid token');
        const user = await userRes.json();
        currentUserRole = user.role;

        // Update UI for Admin
        if (currentUserRole === 'admin') {
            document.querySelectorAll('.admin-only').forEach(el => el.style.display = '');
            if (typeof loadUsersList === 'function') loadUsersList();
        }

        // Update Profile Avatar
        const profilePic = document.getElementById('profile-pic');
        if (profilePic && user.username) {
            profilePic.src = `https://ui-avatars.com/api/?name=${encodeURIComponent(user.username)}&background=1f2937&color=fff&size=128`;
        }
    } catch (err) {
        localStorage.removeItem('dms_token');
        window.location.href = 'login.html';
        return;
    }

    // Logout
    document.getElementById('logout-btn').addEventListener('click', () => {
        localStorage.removeItem('dms_token');
        window.location.href = 'login.html';
    });

    // Navigation Logic
    const navItems = document.querySelectorAll('.nav-item');
    const views = document.querySelectorAll('.view-section');
    const pageTitle = document.getElementById('page-title');

    navItems.forEach(item => {
        item.addEventListener('click', (e) => {
            e.preventDefault();
            // Update active nav state
            navItems.forEach(nav => nav.classList.remove('active'));
            item.classList.add('active');

            // Update title
            pageTitle.textContent = item.querySelector('span').textContent;

            // Show target view
            const targetId = item.getAttribute('data-target');
            views.forEach(view => {
                view.classList.remove('active');
                if (view.id === targetId) {
                    view.classList.add('active');
                    if (targetId === 'dashboard-view') {
                        loadDashboardStats();
                    } else if (targetId === 'users-view' && currentUserRole === 'admin') {
                        loadUsersList();
                    }
                }
            });
        });
    });

    // Load initial view stats if active
    if (document.querySelector('.nav-item.active').getAttribute('data-target') === 'dashboard-view') {
        loadDashboardStats();
    }

    // File Upload UI Logic
    const fileInput = document.getElementById('file-input');
    const dropArea = document.getElementById('drop-area');
    const fileNameDisplay = document.getElementById('file-name-display');

    ['dragenter', 'dragover', 'dragleave', 'drop'].forEach(eventName => {
        dropArea.addEventListener(eventName, preventDefaults, false);
    });

    function preventDefaults(e) {
        e.preventDefault();
        e.stopPropagation();
    }

    ['dragenter', 'dragover'].forEach(eventName => {
        dropArea.addEventListener(eventName, () => dropArea.classList.add('dragover'), false);
    });

    ['dragleave', 'drop'].forEach(eventName => {
        dropArea.addEventListener(eventName, () => dropArea.classList.remove('dragover'), false);
    });

    dropArea.addEventListener('drop', (e) => {
        const dt = e.dataTransfer;
        const files = dt.files;
        if (files.length) {
            fileInput.files = files;
            updateFileName();
        }
    });

    fileInput.addEventListener('change', updateFileName);

    function updateFileName() {
        if (fileInput.files.length > 0) {
            fileNameDisplay.textContent = fileInput.files[0].name;
        } else {
            fileNameDisplay.textContent = '';
        }
    }

    // Upload Submission
    const uploadForm = document.getElementById('upload-form');
    const uploadStatus = document.getElementById('upload-status');
    const uploadBtn = document.getElementById('upload-btn');

    uploadForm.addEventListener('submit', async (e) => {
        e.preventDefault();
        if (fileInput.files.length === 0) return;

        const formData = new FormData();
        formData.append('file', fileInput.files[0]);

        const customerId = document.getElementById('customer_id').value;
        if (customerId) formData.append('customer_id', customerId);

        try {
            uploadBtn.disabled = true;
            uploadBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i><span>Uploading...</span>';

            const response = await fetch(`${API_BASE_URL}/upload/`, {
                method: 'POST',
                headers: {
                    'Authorization': `Bearer ${token}`
                    // Do NOT set Content-Type header with FormData, browser sets it automatically with boundary
                },
                body: formData
            });

            if (!response.ok) throw new Error('Upload failed');

            const data = await response.json();

            uploadStatus.textContent = `Success! Document ID: ${data.id} is now being processed.`;
            uploadStatus.className = 'status-message success';
            uploadForm.reset();
            fileNameDisplay.textContent = '';

        } catch (error) {
            uploadStatus.textContent = `Error: ${error.message}`;
            uploadStatus.className = 'status-message error';
        } finally {
            uploadBtn.disabled = false;
            uploadBtn.innerHTML = '<span>Ingest Document</span><i class="ri-arrow-right-line"></i>';
            setTimeout(() => {
                uploadStatus.className = 'status-message hidden';
            }, 5000);
        }
    });

    // Search Logic
    const searchBtn = document.getElementById('search-btn');
    const searchInput = document.getElementById('search-input');
    const searchResults = document.getElementById('search-results');

    const performSearch = async () => {
        const query = searchInput.value.trim();
        if (!query) return;

        try {
            searchBtn.innerHTML = '<i class="ri-loader-4-line ri-spin"></i>';
            const response = await fetch(`${API_BASE_URL}/search/?q=${encodeURIComponent(query)}`, {
                headers: authHeaders
            });
            if (!response.ok) throw new Error('Search failed');

            const data = await response.json();
            renderSearchResults(data.results, query);
        } catch (error) {
            searchResults.innerHTML = `<div class="empty-state"><i class="ri-error-warning-line"></i><p>Search Error: ${error.message}</p></div>`;
        } finally {
            searchBtn.textContent = 'Search';
        }
    };

    searchBtn.addEventListener('click', performSearch);
    searchInput.addEventListener('keypress', (e) => {
        if (e.key === 'Enter') performSearch();
    });

    function renderSearchResults(results, query) {
        if (!results || results.length === 0) {
            searchResults.innerHTML = `
                <div class="empty-state">
                    <i class="ri-file-search-line"></i>
                    <p>No documents found matching "${query}".</p>
                </div>`;
            return;
        }

        let html = '';
        results.forEach(item => {
            let snippet = item.content || '';
            const lowerSnippet = snippet.toLowerCase();
            const lowerQuery = query.toLowerCase();
            const idx = lowerSnippet.indexOf(lowerQuery);
            if (idx > -1) {
                const start = Math.max(0, idx - 60);
                const end = Math.min(snippet.length, idx + query.length + 60);
                snippet = (start > 0 ? '...' : '') + snippet.substring(start, end) + (end < snippet.length ? '...' : '');
                const regex = new RegExp(`(${query})`, 'gi');
                snippet = snippet.replace(regex, '<span class="highlight">$1</span>');
            } else {
                snippet = snippet.substring(0, 150) + '...';
            }

            const docClass = item.document_class || 'Unclassified';
            const aiSummary = item.summary || '';
            const summaryBlock = aiSummary ? `
                <div class="ai-summary-box">
                    <div class="ai-summary-title"><i class="ri-sparkling-fill"></i> AI Summary</div>
                    <div class="ai-summary-text">${aiSummary}</div>
                </div>
            ` : '';

            const deleteBtnHtml = currentUserRole === 'admin' ? `
                <button class="btn-danger" onclick="deleteDocument(${item.document_id})" style="flex: 0 0 auto;" title="Admin Only">
                    <i class="ri-delete-bin-line"></i>
                </button>
            ` : '';

            html += `
                <div class="result-card">
                    <div class="result-header">
                        <div class="result-title">
                            <i class="ri-file-text-line"></i> ${item.filename}
                            <span class="doc-class-badge"><i class="ri-price-tag-3-line"></i> ${docClass}</span>
                        </div>
                        <div class="result-meta">Customer: ${item.customer_id || 'N/A'}</div>
                    </div>
                    <div class="result-snippet">
                        <strong>Raw Text Match:</strong><br/>
                        ${snippet}
                    </div>
                    ${summaryBlock}
                    <div class="result-footer" style="padding-top: 10px; margin-top: 10px; border-top: 1px dotted #444; display: flex; gap: 10px;">
                        <button class="btn-secondary" onclick="viewAuditTrail(${item.document_id})" style="flex: 1;">
                            <i class="ri-history-line"></i> View Audit Trail
                        </button>
                        <a href="${API_BASE_URL}/documents/${item.document_id}/download" class="btn-primary" target="_blank" style="flex: 1; text-align: center; text-decoration: none; padding: 0.5rem 1rem; border-radius: 8px; font-weight: 500; font-size: 0.9rem; display: flex; align-items: center; justify-content: center; gap: 0.5rem;" download>
                            <i class="ri-download-2-line"></i> Download
                        </a>
                        ${deleteBtnHtml}
                    </div>
                </div>
            `;
        });
        searchResults.innerHTML = html;
    }

    // Create User Form Logic
    const createUserForm = document.getElementById('create-user-form');
    if (createUserForm) {
        createUserForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const username = document.getElementById('new-username').value;
            const password = document.getElementById('new-password').value;
            const role = document.getElementById('new-role').value;

            try {
                const response = await fetch(`${API_BASE_URL}/users/`, {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Authorization': `Bearer ${token}`
                    },
                    body: JSON.stringify({ username, password, role })
                });

                if (!response.ok) {
                    const err = await response.json();
                    throw new Error(err.detail || 'Failed to create user');
                }

                alert('User created successfully!');
                createUserForm.reset();
                loadUsersList();
            } catch (error) {
                alert(`Error: ${error.message}`);
            }
        });
    }
});

// Audit Trail Modal Logic
window.viewAuditTrail = async function (documentId) {
    const modal = document.getElementById('auditModal');
    if (!modal) return;

    const timelineContainer = document.getElementById('auditTimeline');
    modal.classList.add('active');
    timelineContainer.innerHTML = '<div style="padding: 20px; text-align: center;"><i class="ri-loader-4-line ri-spin"></i> Fetching audit logs...</div>';

    try {
        const response = await fetch(`${API_BASE_URL}/documents/${documentId}/audit`, {
            headers: authHeaders
        });
        if (!response.ok) throw new Error(`HTTP Error ${response.status}: Failed to fetch audit logs`);

        const logs = await response.json();
        renderAuditTimeline(logs, timelineContainer);
    } catch (error) {
        console.error("ViewAuditTrail Error:", error);
        timelineContainer.innerHTML = `<div style="padding: 20px; color: #ef4444; border: 1px solid #ef4444; border-radius: 8px; margin: 20px;">
            <i class="ri-error-warning-line"></i> Connection Error: ${error.message} <br/><br/><small>Please press F12 and check the Console/Network tab for details.</small>
        </div>`;
    }
};

function renderAuditTimeline(logs, container) {
    if (!logs || logs.length === 0) {
        container.innerHTML = '<div style="padding: 20px; text-align: center; color: #888;">No audit events found for this document.</div>';
        return;
    }

    let html = '<div class="timeline">';

    const colors = {
        'DOCUMENT_UPLOADED': '#3b82f6',
        'OCR_STARTED': '#8b5cf6',
        'OCR_COMPLETED': '#10b981',
        'AI_ANALYSIS_STARTED': '#f59e0b',
        'AI_ANALYSIS_COMPLETED': '#10b981',
        'INDEXING_STARTED': '#6366f1',
        'DOCUMENT_READY': '#22c55e',
        'STATUS_CHANGED': '#f43f5e',
        'WORKFLOW_ERROR': '#ef4444'
    };

    logs.forEach(log => {
        const color = colors[log.action] || '#888';
        const date = new Date(log.timestamp).toLocaleString();

        html += `
            <div class="timeline-item">
                <div class="timeline-dot" style="border-color: ${color}"></div>
                <div class="timeline-content">
                    <div class="timeline-header">
                        <span class="timeline-action" style="color: ${color}; font-weight: bold;">${log.action.replace(/_/g, ' ')}</span>
                        <span class="timeline-time" style="color: #888; font-size: 12px;">${date}</span>
                    </div>
                    <div class="timeline-actor" style="font-size: 12px; margin-bottom: 8px;">By: ${log.actor}</div>
                    ${log.details ? `<div class="timeline-details" style="font-size: 14px;">${log.details}</div>` : ''}
                </div>
            </div>
        `;
    });

    html += '</div>';
    container.innerHTML = html;
}

// Global modal close logic
window.closeAuditModal = function () {
    const modal = document.getElementById('auditModal');
    if (modal) modal.classList.remove('active');
};

// Dashboard Logic
async function loadDashboardStats() {
    const totalDocsEl = document.getElementById('dash-total-docs');
    const totalStorageEl = document.getElementById('dash-total-storage');
    const activityFeedEl = document.getElementById('recent-activity-feed');

    if (!totalDocsEl || !totalStorageEl) return;

    try {
        const response = await fetch(`${API_BASE_URL}/dashboard/stats`, {
            headers: authHeaders
        });
        if (!response.ok) throw new Error('Failed to fetch stats');

        const data = await response.json();

        // Animate numbers
        animateValue(totalDocsEl, 0, data.total_documents, 1000);

        // Storage is in MB, display as GB if over 1000MB
        if (data.total_storage_mb > 1000) {
            const gb = (data.total_storage_mb / 1024).toFixed(2);
            totalStorageEl.innerHTML = `${gb} <span>GB</span>`;
        } else {
            totalStorageEl.innerHTML = `${data.total_storage_mb.toFixed(2)} <span>MB</span>`;
        }

        // Render Pie Chart
        renderClassChart(data.class_distribution);

        // Render Recent Activity Logs
        if (activityFeedEl) {
            renderAuditTimeline(data.recent_activity, activityFeedEl);
        }

    } catch (error) {
        console.error("Dashboard error:", error);
        totalDocsEl.textContent = "Error";
        totalStorageEl.innerHTML = "Error";
    }
}

function renderClassChart(distribution) {
    const ctx = document.getElementById('classChart');
    if (!ctx) return;

    // Destroy previous instance to avoid hover glitches
    if (classChartInstance) {
        classChartInstance.destroy();
    }

    const labels = Object.keys(distribution);
    const dataVals = Object.values(distribution);

    // Dynamic colors
    const bgColors = [
        'rgba(47, 129, 247, 0.7)',
        'rgba(16, 185, 129, 0.7)',
        'rgba(245, 158, 11, 0.7)',
        'rgba(139, 92, 246, 0.7)',
        'rgba(236, 72, 153, 0.7)',
        'rgba(100, 116, 139, 0.7)'
    ];

    classChartInstance = new Chart(ctx, {
        type: 'doughnut',
        data: {
            labels: labels,
            datasets: [{
                data: dataVals,
                backgroundColor: bgColors,
                borderColor: '#0d1117',
                borderWidth: 2
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: { color: '#c9d1d9', font: { family: 'Outfit', size: 13 } }
                },
                title: {
                    display: true,
                    text: 'AI Document Classification',
                    color: '#c9d1d9',
                    font: { family: 'Outfit', size: 16 }
                }
            }
        }
    });
}

function animateValue(obj, start, end, duration) {
    let startTimestamp = null;
    const step = (timestamp) => {
        if (!startTimestamp) startTimestamp = timestamp;
        const progress = Math.min((timestamp - startTimestamp) / duration, 1);
        obj.innerHTML = Math.floor(progress * (end - start) + start);
        if (progress < 1) {
            window.requestAnimationFrame(step);
        }
    };
    window.requestAnimationFrame(step);
}

// User Management Logic
async function loadUsersList() {
    const usersListEl = document.getElementById('users-list');
    if (!usersListEl) return;

    try {
        const response = await fetch(`${API_BASE_URL}/users/`, {
            headers: authHeaders
        });
        if (!response.ok) throw new Error('Failed to fetch users');
        const users = await response.json();

        let html = '<table style="width: 100%; border-collapse: collapse; text-align: left;">';
        html += `
            <tr style="border-bottom: 1px solid var(--border-color);">
                <th style="padding: 12px;">ID</th>
                <th style="padding: 12px;">Username</th>
                <th style="padding: 12px;">Role</th>
                <th style="padding: 12px;">Created</th>
            </tr>
        `;

        users.forEach(u => {
            const date = new Date(u.created_at).toLocaleDateString();
            const badgeColor = u.role === 'admin' ? '#f59e0b' : '#3b82f6';

            html += `
                <tr style="border-bottom: 1px solid rgba(255,255,255,0.05);">
                    <td style="padding: 12px;">${u.id}</td>
                    <td style="padding: 12px; font-weight: bold;">${u.username}</td>
                    <td style="padding: 12px;"><span style="background: ${badgeColor}; padding: 4px 8px; border-radius: 4px; font-size: 12px;">${u.role.toUpperCase()}</span></td>
                    <td style="padding: 12px; color: var(--text-secondary);">${date}</td>
                </tr>
            `;
        });

        html += '</table>';
        usersListEl.innerHTML = html;

    } catch (error) {
        usersListEl.innerHTML = `<p style="color:#ef4444;">${error.message}</p>`;
    }
}

// Delete Logic
window.deleteDocument = async function (documentId) {
    if (!confirm("Are you sure you want to permanently delete this document from all storage systems?")) {
        return;
    }

    try {
        const response = await fetch(`${API_BASE_URL}/documents/${documentId}`, {
            method: 'DELETE',
            headers: authHeaders
        });

        if (!response.ok) throw new Error('Failed to delete document');

        alert('Document successfully deleted.');

        // Refresh the search view
        document.getElementById('search-btn').click();

        // Refresh dashboard stats if they are open
        if (document.querySelector('.nav-item.active').getAttribute('data-target') === 'dashboard-view') {
            loadDashboardStats();
        }

    } catch (error) {
        alert(`Error deleting document: ${error.message}`);
    }
};
