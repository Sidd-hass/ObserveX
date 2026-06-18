import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3000;

// Dynamic configuration endpoint loaded by index.html at runtime
app.get('/env.js', (req, res) => {
  res.type('application/javascript');
  const envConfig = {
    VITE_API_URL: process.env.VITE_API_URL || 'http://localhost:8081',
    ATLAS_TENANT_ID: process.env.ATLAS_TENANT_ID || '00000000-0000-0000-0000-000000000000'
  };
  res.send(`window.env = ${JSON.stringify(envConfig)};`);
});

// Serve built static assets
app.use(express.static(path.join(__dirname, 'dist')));

// Fallback all other requests to index.html for SPA router support
app.get('/:path*', (req, res) => {
  res.sendFile(path.join(__dirname, 'dist', 'index.html'));
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`React frontend server running on port ${PORT}`);
});
