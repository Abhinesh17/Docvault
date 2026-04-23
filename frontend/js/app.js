/* app.js – main SPA controller */

const App = (() => {
  // ── State ────────────────────────────────────────────────────────
  let state = { view: 'home', docId: null, versionId: null };
  let toastTimer = null;

  // ── Utils ────────────────────────────────────────────────────────
  function fmt(ts) {
    if (!ts) return '—';
    return new Date(ts).toLocaleString('en-IN', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }
  function fmtSize(bytes) {
    if (!bytes) return '0 B';
    const k = 1024;
    const sizes = ['B','KB','MB','GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }
  function esc(str) {
    return String(str || '')
      .replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;')
      .replace(/"/g,'&quot;');
  }
  function loading() {
    return `<div class="loading"><div class="spinner"></div>Loading…</div>`;
  }

  // ── Toast ────────────────────────────────────────────────────────
  function toast(msg, type = 'info') {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = `toast show ${type}`;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { el.className = 'toast'; }, 3000);
  }

  // ── Breadcrumb ───────────────────────────────────────────────────
  function setBreadcrumb(items) {
    const bc = document.getElementById('breadcrumb');
    bc.innerHTML = items.map((item, i) => {
      const isLast = i === items.length - 1;
      return (i > 0 ? '<span class="bc-sep">›</span>' : '') +
        (isLast
          ? `<span class="bc-current">${esc(item.label)}</span>`
          : `<span class="bc-link" onclick="${item.onclick}">${esc(item.label)}</span>`);
    }).join('');
  }

  // ── Modal ────────────────────────────────────────────────────────
  function openModal(html) {
    document.getElementById('modal-body').innerHTML = html;
    document.getElementById('modal-overlay').classList.remove('hidden');
  }
  function closeModal(e) {
    if (e && e.target !== document.getElementById('modal-overlay')) return;
    document.getElementById('modal-overlay').classList.add('hidden');
    document.getElementById('modal-body').innerHTML = '';
  }

  // ── Navigate ─────────────────────────────────────────────────────
  function navigate(view, params = {}) {
    state = { view, ...params };
    const app = document.getElementById('app');
    app.innerHTML = loading();
    document.getElementById('header-actions').innerHTML = '';

    switch (view) {
      case 'home':       renderHome();              break;
      case 'document':   renderDocument(params.docId);  break;
      case 'version':    renderVersion(params.versionId); break;
      case 'compare':    renderCompare(params.v1, params.v2, params.docId); break;
    }
  }

  // ── HOME VIEW ────────────────────────────────────────────────────
  async function renderHome() {
    setBreadcrumb([{ label: 'Documents' }]);
    document.getElementById('header-actions').innerHTML =
      `<button class="btn btn-primary btn-sm" onclick="App.openNewDocModal()">+ New Document</button>`;

    let docs;
    try { docs = await API.getDocuments(); }
    catch (e) { document.getElementById('app').innerHTML = `<p style="color:var(--red);padding:40px">${esc(e.message)}</p>`; return; }

    const app = document.getElementById('app');
    if (!docs.length) {
      app.innerHTML = `
        <div class="page-header">
          <div>
            <h1 class="page-title">Document Vault</h1>
            <p class="page-subtitle">Manage, version, and compare your team's documents.</p>
          </div>
        </div>
        <div class="empty-state">
          <div class="empty-state-icon">📁</div>
          <h3>No documents yet</h3>
          <p>Create your first document to get started.</p>
          <br>
          <button class="btn btn-primary" onclick="App.openNewDocModal()">+ New Document</button>
        </div>`;
      return;
    }

    app.innerHTML = `
      <div class="page-header fade-in">
        <div>
          <h1 class="page-title">Document Vault</h1>
          <p class="page-subtitle">${docs.length} document${docs.length !== 1 ? 's' : ''} — track revisions, compare versions</p>
        </div>
      </div>
      <div class="search-bar">
        <input type="text" id="search-input" placeholder="Search documents…" oninput="App.filterDocs()" />
      </div>
      <div class="docs-grid fade-in" id="docs-grid">
        ${docs.map(doc => docCard(doc)).join('')}
      </div>`;
  }

  function docCard(doc) {
    return `
      <div class="doc-card" onclick="App.navigate('document',{docId:'${esc(doc.id)}'})" data-name="${esc(doc.name.toLowerCase())}">
        <div class="doc-card-header">
          <span class="doc-card-name">${esc(doc.name)}</span>
          ${doc.team ? `<span class="doc-card-team">${esc(doc.team)}</span>` : ''}
        </div>
        ${doc.description ? `<p class="doc-card-desc">${esc(doc.description)}</p>` : ''}
        <div class="doc-card-meta">
          <span>📄 ${doc.version_count || 0} version${doc.version_count !== 1 ? 's' : ''}</span>
          <span>🕐 ${doc.last_updated ? fmt(doc.last_updated) : 'No uploads yet'}</span>
        </div>
      </div>`;
  }

  function filterDocs() {
    const q = document.getElementById('search-input')?.value.toLowerCase() || '';
    document.querySelectorAll('.doc-card').forEach(card => {
      card.style.display = card.dataset.name.includes(q) ? '' : 'none';
    });
  }

  // ── DOCUMENT VIEW ────────────────────────────────────────────────
  async function renderDocument(docId) {
    let doc, versions;
    try {
      [doc, versions] = await Promise.all([API.getDocument(docId), API.getVersions(docId)]);
    } catch (e) {
      document.getElementById('app').innerHTML = `<p style="color:var(--red);padding:40px">${esc(e.message)}</p>`;
      return;
    }

    setBreadcrumb([
      { label: 'Documents', onclick: "App.navigate('home')" },
      { label: doc.name }
    ]);
    document.getElementById('header-actions').innerHTML = `
      <button class="btn btn-ghost btn-sm" onclick="App.openCompareModal('${esc(docId)}')">⇄ Compare</button>
      <button class="btn btn-primary btn-sm" onclick="App.openUploadModal('${esc(docId)}')">↑ Upload Version</button>`;

    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="doc-info-bar fade-in">
        <div class="doc-info-left">
          <div class="doc-info-title">${esc(doc.name)}</div>
          ${doc.description ? `<div class="doc-info-desc">${esc(doc.description)}</div>` : ''}
          <div class="doc-info-tags">
            ${doc.team ? `<span class="doc-card-team">${esc(doc.team)}</span>` : ''}
            <span style="font-size:.75rem;color:var(--text-muted)">Created ${fmt(doc.created_at)}</span>
          </div>
        </div>
        <button class="btn btn-danger btn-sm" onclick="App.confirmDeleteDoc('${esc(doc.id)}','${esc(doc.name)}')">🗑 Delete</button>
      </div>

      <div class="versions-header">
        <span class="versions-title">Version History</span>
        <div class="versions-actions">
          <span style="font-size:.78rem;color:var(--text-muted)">${versions.length} version${versions.length !== 1 ? 's' : ''}</span>
        </div>
      </div>

      ${versions.length === 0
        ? `<div class="empty-state"><div class="empty-state-icon">📭</div><h3>No versions uploaded yet</h3>
           <p>Upload the first version of this document.</p><br>
           <button class="btn btn-primary" onclick="App.openUploadModal('${esc(docId)}')">↑ Upload Version</button></div>`
        : `<div class="timeline fade-in">${versions.map((v, i) => versionItem(v, i === 0)).join('')}</div>`}`;
  }

  function versionItem(v, isLatest) {
    return `
      <div class="version-item">
        <div class="version-dot${isLatest ? ' latest' : ''}"></div>
        <div class="version-card">
          <div class="version-card-top">
            <div style="display:flex;align-items:center;gap:10px">
              <span class="version-badge">v${v.version_number}</span>
              <span class="version-filename">${esc(v.file_name)}</span>
              ${isLatest ? `<span style="font-size:.68rem;color:var(--green);background:var(--green-bg);padding:2px 7px;border-radius:4px;font-weight:700">LATEST</span>` : ''}
            </div>
            <div class="version-actions">
              <button class="btn btn-ghost btn-sm" onclick="App.navigate('version',{versionId:'${esc(v.id)}'})">👁 View</button>
            </div>
          </div>
          <div class="version-meta-row">
            <span>👤 ${esc(v.uploaded_by)}</span>
            <span>📦 ${fmtSize(v.file_size)}</span>
            <span>🕐 ${fmt(v.uploaded_at)}</span>
          </div>
          ${v.notes ? `<div class="version-notes">"${esc(v.notes)}"</div>` : ''}
        </div>
      </div>`;
  }

  // ── VERSION VIEW ─────────────────────────────────────────────────
  async function renderVersion(versionId) {
    let version, contentData, comments;
    try {
      [version, contentData, comments] = await Promise.all([
        API.getVersion(versionId),
        API.getVersionContent(versionId),
        API.getComments(versionId)
      ]);
    } catch (e) {
      document.getElementById('app').innerHTML = `<p style="color:var(--red);padding:40px">${esc(e.message)}</p>`;
      return;
    }

    // Fetch doc name for breadcrumb
    let docName = 'Document';
    try { const d = await API.getDocument(version.document_id); docName = d.name; } catch (_) {}

    setBreadcrumb([
      { label: 'Documents', onclick: "App.navigate('home')" },
      { label: docName, onclick: `App.navigate('document',{docId:'${esc(version.document_id)}'})` },
      { label: `v${version.version_number} — ${version.file_name}` }
    ]);
    document.getElementById('header-actions').innerHTML =
      `<a href="/uploads/${esc(version.file_path.split('/').pop())}" download="${esc(version.file_name)}" class="btn btn-ghost btn-sm">↓ Download</a>`;

    const app = document.getElementById('app');
    app.innerHTML = `
      <div class="version-detail-header fade-in">
        <div style="display:flex;align-items:center;gap:10px;margin-bottom:4px">
          <span class="version-badge">v${version.version_number}</span>
          <span style="font-family:var(--font-display);font-size:1.25rem;font-weight:700">${esc(version.file_name)}</span>
        </div>
        ${version.notes ? `<p style="color:var(--text-sub);font-size:.82rem;font-style:italic;margin-top:6px">"${esc(version.notes)}"</p>` : ''}
        <div class="version-detail-meta">
          <div class="meta-item"><span class="meta-label">Uploaded by</span><span class="meta-value">${esc(version.uploaded_by)}</span></div>
          <div class="meta-item"><span class="meta-label">Date</span><span class="meta-value">${fmt(version.uploaded_at)}</span></div>
          <div class="meta-item"><span class="meta-label">File size</span><span class="meta-value">${fmtSize(version.file_size)}</span></div>
          <div class="meta-item"><span class="meta-label">Type</span><span class="meta-value">${esc(version.mime_type)}</span></div>
        </div>
      </div>

      <div class="content-viewer fade-in">
        <div class="content-viewer-header">
          <span class="content-viewer-title">File Preview</span>
        </div>
        ${contentData.binary
          ? `<div class="binary-notice">🔒 Binary file — content preview not available.<br>
             Use the Download button to open this file.</div>`
          : `<pre class="content-pre">${esc(contentData.content)}</pre>`}
      </div>

      <div class="comments-section fade-in">
        <div class="comments-header">💬 Comments (${comments.length})</div>
        <div class="comments-list" id="comments-list">
          ${comments.length === 0
            ? `<p style="color:var(--text-muted);font-size:.82rem;padding:4px 0">No comments yet. Be the first.</p>`
            : comments.map(c => commentHTML(c)).join('')}
        </div>
        <div class="comment-form">
          <div class="comment-form-row">
            <input type="text" id="comment-author" placeholder="Your name" />
          </div>
          <textarea id="comment-text" placeholder="Write a comment…"></textarea>
          <div style="display:flex;justify-content:flex-end">
            <button class="btn btn-primary btn-sm" onclick="App.submitComment('${esc(versionId)}')">Post Comment</button>
          </div>
        </div>
      </div>`;
  }

  function commentHTML(c) {
    return `
      <div class="comment-item" id="comment-${esc(c.id)}">
        <div class="comment-top">
          <span class="comment-author">${esc(c.author)}</span>
          <div style="display:flex;gap:10px;align-items:center">
            <span class="comment-date">${fmt(c.created_at)}</span>
            <span class="comment-delete" onclick="App.deleteComment('${esc(c.id)}')">✕</span>
          </div>
        </div>
        <div class="comment-text">${esc(c.content)}</div>
      </div>`;
  }

  async function submitComment(versionId) {
    const author  = document.getElementById('comment-author')?.value.trim();
    const content = document.getElementById('comment-text')?.value.trim();
    if (!author || !content) { toast('Author and comment text are required', 'error'); return; }
    try {
      const c = await API.addComment(versionId, { author, content });
      const list = document.getElementById('comments-list');
      if (list.querySelector('p')) list.innerHTML = '';
      list.insertAdjacentHTML('beforeend', commentHTML(c));
      document.getElementById('comment-author').value = '';
      document.getElementById('comment-text').value = '';
      toast('Comment added', 'success');
    } catch (e) { toast(e.message, 'error'); }
  }

  async function deleteComment(id) {
    try {
      await API.deleteComment(id);
      document.getElementById(`comment-${id}`)?.remove();
      toast('Comment deleted', 'info');
    } catch (e) { toast(e.message, 'error'); }
  }

  // ── COMPARE VIEW ─────────────────────────────────────────────────
  async function renderCompare(v1Id, v2Id, docId) {
    let result;
    try { result = await API.compare(v1Id, v2Id); }
    catch (e) {
      document.getElementById('app').innerHTML = `<p style="color:var(--red);padding:40px">${esc(e.message)}</p>`;
      return;
    }

    let docName = 'Document';
    if (docId) { try { const d = await API.getDocument(docId); docName = d.name; } catch (_) {} }

    setBreadcrumb([
      { label: 'Documents', onclick: "App.navigate('home')" },
      { label: docName, onclick: `App.navigate('document',{docId:'${esc(docId || '')}'})` },
      { label: `Compare v${result.v1.version_number} ↔ v${result.v2.version_number}` }
    ]);
    document.getElementById('header-actions').innerHTML = '';

    const app = document.getElementById('app');

    let diffHTML;
    if (result.binary) {
      diffHTML = `<div class="diff-binary-msg">⚠️ ${esc(result.message)}</div>`;
    } else {
      diffHTML = buildDiffHTML(result.diff);
    }

    app.innerHTML = `
      <div class="page-header fade-in">
        <h1 class="page-title">Version Comparison</h1>
      </div>

      <div class="compare-header fade-in">
        <div class="compare-version-card" style="border-left:3px solid var(--red)">
          <div class="version-badge">v${result.v1.version_number}</div>
          <div class="fname">${esc(result.v1.file_name)}</div>
          <div class="fmeta">by ${esc(result.v1.uploaded_by)} · ${fmt(result.v1.uploaded_at)}</div>
        </div>
        <div class="compare-version-card" style="border-left:3px solid var(--green)">
          <div class="version-badge">v${result.v2.version_number}</div>
          <div class="fname">${esc(result.v2.file_name)}</div>
          <div class="fmeta">by ${esc(result.v2.uploaded_by)} · ${fmt(result.v2.uploaded_at)}</div>
        </div>
      </div>

      ${!result.binary ? `
      <div class="diff-stats fade-in">
        <span class="diff-stat add">+${result.stats.additions} additions</span>
        <span class="diff-stat del">−${result.stats.deletions} deletions</span>
        <span class="diff-stat unch">${result.stats.unchanged} unchanged</span>
      </div>` : ''}

      <div class="diff-viewer fade-in">
        <div class="diff-viewer-header">Unified Diff</div>
        <div class="diff-content">${diffHTML}</div>
      </div>`;
  }

  function buildDiffHTML(diff) {
    if (!diff || !diff.length) return '<div class="diff-binary-msg">No differences found.</div>';

    let lines = [];
    let oldLine = 1, newLine = 1;

    diff.forEach(part => {
      const partLines = part.value.split('\n');
      // The split creates an empty string at the end if value ends in \n
      const count = part.value.endsWith('\n') ? partLines.length - 1 : partLines.length;

      for (let i = 0; i < count; i++) {
        const text = partLines[i];
        if (part.added) {
          lines.push({ type: 'added',     old: null,    new: newLine++, text });
        } else if (part.removed) {
          lines.push({ type: 'removed',   old: oldLine++, new: null,  text });
        } else {
          lines.push({ type: 'unchanged', old: oldLine++, new: newLine++, text });
        }
      }
    });

    return lines.map(l => `
      <div class="diff-line ${l.type}">
        <span class="diff-line-num">${l.old ?? ''}</span>
        <span class="diff-line-num">${l.new ?? ''}</span>
        <span class="diff-line-sign">${l.type === 'added' ? '+' : l.type === 'removed' ? '−' : ' '}</span>
        <span class="diff-line-text">${esc(l.text)}</span>
      </div>`).join('');
  }

  // ── MODALS ───────────────────────────────────────────────────────

  function openNewDocModal() {
    openModal(`
      <h2 class="modal-title">New Document</h2>
      <div class="form-group">
        <label class="form-label">Document Name *</label>
        <input type="text" id="m-name" placeholder="e.g. Project Proposal" autofocus />
      </div>
      <div class="form-group">
        <label class="form-label">Description</label>
        <textarea id="m-desc" placeholder="Brief description…"></textarea>
      </div>
      <div class="form-group">
        <label class="form-label">Team</label>
        <input type="text" id="m-team" placeholder="e.g. Engineering, Design…" />
      </div>
      <div class="form-footer">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="App.submitNewDoc()">Create Document</button>
      </div>`);
    setTimeout(() => document.getElementById('m-name')?.focus(), 50);
  }

  async function submitNewDoc() {
    const name = document.getElementById('m-name')?.value.trim();
    if (!name) { toast('Document name is required', 'error'); return; }
    try {
      await API.createDocument({
        name,
        description: document.getElementById('m-desc')?.value.trim(),
        team: document.getElementById('m-team')?.value.trim()
      });
      closeModal();
      toast('Document created!', 'success');
      navigate('home');
    } catch (e) { toast(e.message, 'error'); }
  }

  function openUploadModal(docId) {
    openModal(`
      <h2 class="modal-title">Upload New Version</h2>
      <div class="form-group">
        <label class="form-label">File *</label>
        <div class="file-drop" id="file-drop" onclick="document.getElementById('m-file').click()">
          <input type="file" id="m-file" onchange="App.onFileSelect(this)" />
          <div>Click to select a file</div>
          <div style="font-size:.72rem;margin-top:4px;color:var(--text-muted)">Max 50 MB</div>
          <div class="file-name" id="file-name-display"></div>
        </div>
      </div>
      <div class="form-group">
        <label class="form-label">Uploaded by</label>
        <input type="text" id="m-uploader" placeholder="Your name" />
      </div>
      <div class="form-group">
        <label class="form-label">Release Notes</label>
        <textarea id="m-notes" placeholder="What changed in this version?"></textarea>
      </div>
      <div class="form-footer">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="App.submitUpload('${esc(docId)}')">Upload Version</button>
      </div>`);

    // Drag & drop
    const drop = document.getElementById('file-drop');
    drop.addEventListener('dragover', e => { e.preventDefault(); drop.classList.add('dragover'); });
    drop.addEventListener('dragleave', () => drop.classList.remove('dragover'));
    drop.addEventListener('drop', e => {
      e.preventDefault();
      drop.classList.remove('dragover');
      const file = e.dataTransfer.files[0];
      if (file) {
        const dt = new DataTransfer();
        dt.items.add(file);
        document.getElementById('m-file').files = dt.files;
        document.getElementById('file-name-display').textContent = file.name;
      }
    });
  }

  function onFileSelect(input) {
    const name = input.files[0]?.name || '';
    document.getElementById('file-name-display').textContent = name;
  }

  async function submitUpload(docId) {
    const fileInput = document.getElementById('m-file');
    if (!fileInput?.files[0]) { toast('Please select a file', 'error'); return; }
    const fd = new FormData();
    fd.append('file', fileInput.files[0]);
    fd.append('uploaded_by', document.getElementById('m-uploader')?.value.trim() || 'Anonymous');
    fd.append('notes', document.getElementById('m-notes')?.value.trim() || '');
    try {
      await API.uploadVersion(docId, fd);
      closeModal();
      toast('Version uploaded!', 'success');
      navigate('document', { docId });
    } catch (e) { toast(e.message, 'error'); }
  }

  async function openCompareModal(docId) {
    let versions;
    try { versions = await API.getVersions(docId); }
    catch (e) { toast(e.message, 'error'); return; }

    if (versions.length < 2) {
      toast('You need at least 2 versions to compare', 'info');
      return;
    }

    const opts = versions.map(v => `<option value="${esc(v.id)}">v${v.version_number} — ${esc(v.file_name)}</option>`).join('');
    openModal(`
      <h2 class="modal-title">Compare Versions</h2>
      <div class="form-group">
        <label class="form-label">Version A (Base)</label>
        <select id="m-v1">${opts}</select>
      </div>
      <div class="form-group">
        <label class="form-label">Version B (Newer)</label>
        <select id="m-v2">${opts}</select>
      </div>
      <div class="form-footer">
        <button class="btn btn-ghost" onclick="App.closeModal()">Cancel</button>
        <button class="btn btn-primary" onclick="App.submitCompare('${esc(docId)}')">Compare →</button>
      </div>`);

    // Default: first vs second
    if (versions.length >= 2) {
      document.getElementById('m-v1').value = versions[versions.length - 1].id; // oldest
      document.getElementById('m-v2').value = versions[0].id;                   // newest
    }
  }

  function submitCompare(docId) {
    const v1 = document.getElementById('m-v1')?.value;
    const v2 = document.getElementById('m-v2')?.value;
    if (!v1 || !v2) return;
    if (v1 === v2) { toast('Select two different versions', 'error'); return; }
    closeModal();
    navigate('compare', { v1, v2, docId });
  }

  async function confirmDeleteDoc(docId, docName) {
    if (!confirm(`Delete "${docName}" and all its versions? This cannot be undone.`)) return;
    try {
      await API.deleteDocument(docId);
      toast('Document deleted', 'info');
      navigate('home');
    } catch (e) { toast(e.message, 'error'); }
  }

  // ── Init ─────────────────────────────────────────────────────────
  function init() {
    navigate('home');
  }

  document.addEventListener('DOMContentLoaded', init);

  // ── Public API ───────────────────────────────────────────────────
  return {
    navigate,
    closeModal: (e) => {
      if (e) closeModal(e);
      else { document.getElementById('modal-overlay').classList.add('hidden'); }
    },
    openNewDocModal,
    submitNewDoc,
    openUploadModal,
    onFileSelect,
    submitUpload,
    openCompareModal,
    submitCompare,
    submitComment,
    deleteComment,
    confirmDeleteDoc,
    filterDocs,
  };
})();
