const API_BASE = (import.meta.env.VITE_API_BASE_URL || '/api/v1').replace(/\/$/, '');
const HEALTH_URL = API_BASE.startsWith('/') ? '/health' : `${API_BASE.replace(/\/api\/v1$/, '')}/health`;

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, options);
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : await response.text();
  if (!response.ok) {
    const message = payload?.error?.message || `Request failed (${response.status})`;
    throw new Error(message);
  }
  return payload;
}

export function scoreFile(file) {
  const form = new FormData();
  form.append('file', file);
  return request('/score', { method: 'POST', body: form });
}

export function getMeta() { return request('/meta'); }
export function getHealth() { return fetch(HEALTH_URL).then(async (response) => {
  const value = await response.json();
  if (!response.ok) throw new Error(value?.error?.message || `Request failed (${response.status})`);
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
