const express = require('express');
const { v4: uuidv4 } = require('uuid');
const db = require('../db');

const router = express.Router();

// GET /api/versions/:id/comments
router.get('/versions/:id/comments', (req, res) => {
  const comments = db.prepare(
    'SELECT * FROM comments WHERE version_id = ? ORDER BY created_at ASC'
  ).all(req.params.id);
  res.json(comments);
});

// POST /api/versions/:id/comments
router.post('/versions/:id/comments', (req, res) => {
  const { author, content } = req.body;
  if (!author?.trim() || !content?.trim())
    return res.status(400).json({ error: 'Author and content are required' });

  const version = db.prepare('SELECT id FROM versions WHERE id = ?').get(req.params.id);
  if (!version) return res.status(404).json({ error: 'Version not found' });

  const id = uuidv4();
  db.prepare(
    'INSERT INTO comments (id, version_id, author, content, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(id, req.params.id, author.trim(), content.trim(), Date.now());

  res.status(201).json(db.prepare('SELECT * FROM comments WHERE id = ?').get(id));
});

// DELETE /api/comments/:id
router.delete('/comments/:id', (req, res) => {
  db.prepare('DELETE FROM comments WHERE id = ?').run(req.params.id);
  res.json({ success: true });
});

module.exports = router;
