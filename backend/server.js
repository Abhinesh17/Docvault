const express = require('express');
const cors = require('cors');
const path = require('path');
const documentsRouter = require('./routes/documents');
const commentsRouter  = require('./routes/comments');

const app  = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// Serve static frontend
app.use(express.static(path.join(__dirname, '../frontend')));

// Serve raw uploaded files (for download)
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

// API
app.use('/api', documentsRouter);
app.use('/api', commentsRouter);

// SPA fallback
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../frontend/index.html'));
});

app.listen(PORT, () => {
  console.log(`\n🗄️  DocVault running at http://localhost:${PORT}\n`);
});
