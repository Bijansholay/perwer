const configuredUrl = (import.meta.env.VITE_API_URL || import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const API_BASE = configuredUrl.startsWith('/') || configuredUrl.endsWith('/api/v1') ? configuredUrl : `${configuredUrl}/api/v1`;
const HEALTH_URL = API_BASE.startsWith('/') ? '/health' : `${API_BASE.replace(/\/api\/v1$/, '')}/health`;

async function request(path, options = {}) {
  const headers = new Headers(options.headers || {});
  if (import.meta.env.VITE_API_KEY) headers.set('X-API-Key', import.meta.env.VITE_API_KEY);
  const response = await fetch(`${API_BASE}${path}`, { ...options, headers });
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = payload?.error?.message || fallbackError(payload?.error?.code, payload?.error?.details, response.status);
    throw new Error(message);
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
export function getHealth() { return fetch(HEALTH_URL, { headers: import.meta.env.VITE_API_KEY ? { 'X-API-Key': import.meta.env.VITE_API_KEY } : {} }).then(async (response) => {
  const value = await response.json();
  if (!response.ok) throw new Error(value?.error?.message || fallbackError(value?.error?.code, value?.error?.details, response.status));
  return value;
}); }
export function getModelCard() { return request('/model/card'); }
export function listRuns(page = 1, pageSize = 10) {
  return request(`/runs?page=${page}&page_size=${pageSize}`);
}
export function getRun(runId) { return request(`/runs/${encodeURIComponent(runId)}`); }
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
    UNAUTHORIZED: 'Access key missing or wrong',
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
