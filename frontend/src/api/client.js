const configuredUrl = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const API_BASE = configuredUrl.startsWith('/') || configuredUrl.endsWith('/api/v1') ? configuredUrl : `${configuredUrl}/api/v1`;
const HEALTH_URL = API_BASE.startsWith('/') ? '/health' : `${API_BASE.replace(/\/api\/v1$/, '')}/health`;

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  const method = (options.method || 'GET').toUpperCase();
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) headers.set('X-Requested-With', 'perwer');
  const response = await fetch(`${API_BASE}${path}`, { ...options, method, headers, credentials: 'same-origin' });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = payload?.error?.message || fallbackError(payload?.error?.code, payload?.error?.details, response.status);
    const error = new Error(message);
    error.code = payload?.error?.code;
    error.status = response.status;
    error.retryAfter = Number(response.headers.get('Retry-After') || payload?.error?.details?.retry_after_seconds || 0);
    if (response.status === 429) {
      window.dispatchEvent(new CustomEvent('perwer:rate-limited', { detail: { retryAfter: error.retryAfter || 60 } }));
    }
    if (response.status === 401 && !path.startsWith('/auth/login') && !path.startsWith('/auth/me')) {
      window.dispatchEvent(new CustomEvent('perwer:unauthenticated', { detail: { message } }));
    }
    throw error;
  }
  return payload;
}

export function scoreFile(file) {
  const form = new FormData();
  form.append('file', file);
  return request('/score', { method: 'POST', body: form });
}
export function scoreRows(rows) { return request('/score', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows }) }); }
export function explainFile(file, siteId) {
  const form = new FormData();
  form.append('file', file);
  return request(`/score/explain?site_id=${encodeURIComponent(siteId)}`, { method: 'POST', body: form });
}
export function explainRows(rows, siteId) { return request('/score/explain', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ rows, site_id: siteId }) }); }

export function getMeta() { return request('/meta'); }
export function getManualForm() { return request('/manual-form'); }
export function getHealth() { return fetch(HEALTH_URL, { credentials: 'same-origin' }).then(async (response) => {
  const value = await response.json();
  if (!response.ok) throw new Error(value?.error?.message || fallbackError(value?.error?.code, value?.error?.details, response.status));
  return value;
}); }
export function signupRequest(email) { return request('/auth/signup-request', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }); }
export function loginUser(email, password) { return request('/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email, password }) }); }
export function logoutUser() { return request('/auth/logout', { method: 'POST' }); }
export function getCurrentUser() { return request('/auth/me'); }
export function setPassword(token, password) { return request('/auth/set-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) }); }
export function forgotPassword(email) { return request('/auth/forgot-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }); }
export function resetPassword(token, password) { return request('/auth/reset-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, password }) }); }
export function changePassword(currentPassword, newPassword) { return request('/auth/change-password', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }) }); }
export function listSignupRequests(status, page = 1, pageSize = 20) { return request(`/admin/signup-requests?status=${encodeURIComponent(status)}&page=${page}&page_size=${pageSize}`); }
export function approveSignupRequest(id) { return request(`/admin/signup-requests/${encodeURIComponent(id)}/approve`, { method: 'POST' }); }
export function rejectSignupRequest(id, reason) { return request(`/admin/signup-requests/${encodeURIComponent(id)}/reject`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ reason }) }); }
export function listAdminUsers(page = 1, pageSize = 20) { return request(`/admin/users?page=${page}&page_size=${pageSize}`); }
export function createAdminAccount(email) { return request('/admin/admins', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email }) }); }
export function adminUserAction(id, action) { return request(`/admin/users/${encodeURIComponent(id)}/${action}`, { method: 'POST' }); }
export function getModelCard() { return request('/model/card'); }
export function listRuns(page = 1, pageSize = 10) {
  return request(`/runs?page=${page}&page_size=${pageSize}`);
}
export function getRun(runId) { return request(`/runs/${encodeURIComponent(runId)}`); }
export function deleteRun(runId) { return request(`/runs/${encodeURIComponent(runId)}`, { method: 'DELETE' }); }
export function getSite(runId, siteId) {
  return request(`/runs/${encodeURIComponent(runId)}/sites/${encodeURIComponent(siteId)}`);
}
export function getTemplateUrl() { return `${API_BASE}/template`; }

function fallbackError(code, details, status) {
  const messages = {
    FILE_TOO_LARGE: 'File is too large',
    UNSUPPORTED_FILE: 'Please upload a .csv or .xlsx file',
    UNREADABLE_FILE: 'We could not read this file',
    BAD_DATES: 'Dates must be DD/MM/YYYY',
    FUTURE_DATES: 'File contains dates in the future',
    NO_SCORABLE_SITES: 'Not enough history. Each site needs at least 7 days, 14 or more is best.',
    RUN_NOT_FOUND: 'Not found. Return to the watchlist to choose another run.',
    SITE_NOT_FOUND: 'Not found. Return to the watchlist to choose another site.',
    RATE_LIMITED: 'Too many attempts. Try again later.',
    RATE_LIMIT_UNAVAILABLE: 'Authentication is temporarily unavailable. Try again shortly.',
    NOT_AUTHENTICATED: 'Sign in to continue.',
    SESSION_EXPIRED: 'Your session ended. Please sign in again.',
    INVALID_CREDENTIALS: 'Invalid email or password.',
    CSRF_FAILED: 'The request could not be verified. Refresh the page and try again.',
    TOKEN_INVALID: 'This link is invalid or has expired.',
    WEAK_PASSWORD: 'Choose a stronger password.',
    INTERNAL_ERROR: 'Something went wrong. Try again.',
  };
  if (code === 'MISSING_COLUMNS') {
    const columns = details?.missing || details?.missing_columns || details?.columns || [];
    return columns.length ? `Missing required columns: ${columns.join(', ')}` : 'Required columns are missing';
  }
  if (code === 'BAD_DATES') {
    const badValues = details?.bad_values || details?.samples || [];
    if (badValues.length) return `Dates must be DD/MM/YYYY. Examples: ${badValues.join(', ')}`;
    if (details?.reason) return details.reason;
  }
  if (code === 'FUTURE_DATES' && details?.reason) return details.reason;
  return messages[code] || `Request failed (${status})`;
}
