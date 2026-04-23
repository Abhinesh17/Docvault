/* api.js – thin wrapper around fetch for all backend calls */

const API = (() => {
  const BASE = '/api';

  async function request(method, path, body = null, isFormData = false) {
    const opts = {
      method,
      headers: isFormData ? {} : { 'Content-Type': 'application/json' },
    };
    if (body) opts.body = isFormData ? body : JSON.stringify(body);

    const res = await fetch(BASE + path, opts);
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  return {
    // ── Documents ──────────────────────────────────────────
    getDocuments:      ()       => request('GET',    '/documents'),
    getDocument:       (id)     => request('GET',    `/documents/${id}`),
    createDocument:    (body)   => request('POST',   '/documents', body),
    deleteDocument:    (id)     => request('DELETE', `/documents/${id}`),

    // ── Versions ───────────────────────────────────────────
    getVersions:       (docId)  => request('GET',    `/documents/${docId}/versions`),
    uploadVersion:     (docId, fd) => request('POST', `/documents/${docId}/versions`, fd, true),
    getVersion:        (id)     => request('GET',    `/versions/${id}`),
    getVersionContent: (id)     => request('GET',    `/versions/${id}/content`),
    compare:           (v1, v2) => request('GET',    `/compare?v1=${v1}&v2=${v2}`),

    // ── Comments ───────────────────────────────────────────
    getComments:       (vId)    => request('GET',    `/versions/${vId}/comments`),
    addComment:        (vId, b) => request('POST',   `/versions/${vId}/comments`, b),
    deleteComment:     (id)     => request('DELETE', `/comments/${id}`),
  };
})();
