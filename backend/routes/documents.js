const express  = require('express');
const multer   = require('multer');
const path     = require('path');
const fs       = require('fs');
const { v4: uuidv4 } = require('uuid');
const Diff     = require('diff');
const db       = require('../db');

const router = express.Router();

// ── File upload config ────────────────────────────────────────────────────────
const uploadsDir = path.join(__dirname, '../uploads');
if (!fs.existsSync(uploadsDir)) fs.mkdirSync(uploadsDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, uploadsDir),
  filename:    (req, file, cb) => {
    const safeName = `${Date.now()}-${uuidv4()}${path.extname(file.originalname)}`;
    cb(null, safeName);
  }
});
const upload = multer({ storage, limits: { fileSize: 50 * 1024 * 1024 } });

// ── Helpers ───────────────────────────────────────────────────────────────────
const TEXT_EXTENSIONS = ['.txt','.md','.js','.ts','.jsx','.tsx','.html',
                          '.css','.json','.xml','.csv','.py','.sh','.yaml','.yml'];

function isTextFile(version) {
  const ext = path.extname(version.file_name).toLowerCase();
  return version.mime_type.startsWith('text/')
      || ['application/json','application/xml'].includes(version.mime_type)
      || TEXT_EXTENSIONS.includes(ext);
}

// ── Documents ─────────────────────────────────────────────────────────────────

// GET /api/documents
router.get('/documents', (req, res) => {
  const docs = db.prepare(`
    SELECT d.*,
      COUNT(v.id)       AS version_count,
      MAX(v.uploaded_at) AS last_updated
    FROM documents d
    LEFT JOIN versions v ON v.document_id = d.id
    GROUP BY d.id
    ORDER BY d.created_at DESC
  `).all();
  res.json(docs);
});

// POST /api/documents
router.post('/documents', (req, res) => {
  const { name, description, team } = req.body;
  if (!name?.trim()) return res.status(400).json({ error: 'Document name is required' });

  const id = uuidv4();
  db.prepare('INSERT INTO documents (id, name, description, team, created_at) VALUES (?, ?, ?, ?, ?)')
    .run(id, name.trim(), description || '', team || '', Date.now());

  res.status(201).json(db.prepare('SELECT * FROM documents WHERE id = ?').get(id));
});

// GET /api/documents/:id
router.get('/documents/:id', (req, res) => {
  const doc = db.prepare('SELECT * FROM documents WHERE id = ?').get(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document not found' });
  res.json(doc);
});

// DELETE /api/documents/:id
router.delete('/documents/:id', (req, res) => {
  const versions = db.prepare('SELECT file_path FROM versions WHERE document_id = ?').all(req.params.id);
  versions.forEach(v => { try { fs.unlinkSync(v.file_path); } catch (_) {} });
  db.prepare('DELETE FROM documents WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

// ── Versions ──────────────────────────────────────────────────────────────────

// GET /api/documents/:id/versions
router.get('/documents/:id/versions', (req, res) => {
  const versions = db.prepare(
    'SELECT * FROM versions WHERE document_id = ? ORDER BY version_number DESC'
  ).all(req.params.id);
  res.json(versions);
});

// POST /api/documents/:id/versions  (file upload)
router.post('/documents/:id/versions', upload.single('file'), (req, res) => {
  if (!req.file) return res.status(400).json({ error: 'No file uploaded' });

  const doc = db.prepare('SELECT id FROM documents WHERE id = ?').get(req.params.id);
  if (!doc) return res.status(404).json({ error: 'Document not found' });

  const { max } = db.prepare(
    'SELECT MAX(version_number) AS max FROM versions WHERE document_id = ?'
  ).get(req.params.id);
  const versionNumber = (max || 0) + 1;

  const id = uuidv4();
  db.prepare(`
    INSERT INTO versions
      (id, document_id, version_number, file_name, file_path, file_size, mime_type, uploaded_by, notes, uploaded_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id, req.params.id, versionNumber,
    req.file.originalname, req.file.path,
    req.file.size, req.file.mimetype,
    req.body.uploaded_by || 'Anonymous',
    req.body.notes || '',
    Date.now()
  );

  res.status(201).json(db.prepare('SELECT * FROM versions WHERE id = ?').get(id));
});

// GET /api/versions/:id
router.get('/versions/:id', (req, res) => {
  const version = db.prepare('SELECT * FROM versions WHERE id = ?').get(req.params.id);
  if (!version) return res.status(404).json({ error: 'Version not found' });
  res.json(version);
});

// GET /api/versions/:id/content  – returns raw text for preview
router.get('/versions/:id/content', (req, res) => {
  const version = db.prepare('SELECT * FROM versions WHERE id = ?').get(req.params.id);
  if (!version) return res.status(404).json({ error: 'Version not found' });

  if (!isTextFile(version))
    return res.json({ binary: true, message: 'Binary file — content preview not available' });

  try {
    const content = fs.readFileSync(version.file_path, 'utf-8');
    res.json({ binary: false, content });
  } catch (e) {
    res.status(500).json({ error: 'Could not read file: ' + e.message });
  }
});

// GET /api/compare?v1=<id>&v2=<id>
router.get('/compare', (req, res) => {
  const { v1, v2 } = req.query;
  if (!v1 || !v2) return res.status(400).json({ error: 'Both v1 and v2 are required' });

  const version1 = db.prepare('SELECT * FROM versions WHERE id = ?').get(v1);
  const version2 = db.prepare('SELECT * FROM versions WHERE id = ?').get(v2);
  if (!version1 || !version2) return res.status(404).json({ error: 'One or both versions not found' });

  if (!isTextFile(version1) || !isTextFile(version2)) {
    return res.json({
      binary: true,
      v1: version1, v2: version2,
      message: 'One or both files are binary — text diff is unavailable'
    });
  }

  try {
    const c1 = fs.readFileSync(version1.file_path, 'utf-8');
    const c2 = fs.readFileSync(version2.file_path, 'utf-8');
    const diff = Diff.diffLines(c1, c2);

    let additions = 0, deletions = 0, unchanged = 0;
    diff.forEach(p => {
      const n = p.count || 0;
      if (p.added)        additions += n;
      else if (p.removed) deletions += n;
      else                unchanged += n;
    });

    res.json({ binary: false, v1: version1, v2: version2, diff, stats: { additions, deletions, unchanged } });
  } catch (e) {
    res.status(500).json({ error: 'Diff failed: ' + e.message });
  }
});

module.exports = router;
