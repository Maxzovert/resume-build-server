const express = require('express');
const cors = require('cors');
const { exec } = require('child_process');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

app.get('/health', (_req, res) => {
  res.json({ status: 'ok' });
});

app.post('/compile', async (req, res) => {
  const { latex } = req.body;

  if (!latex) {
    return res.status(400).json({ error: 'No LaTeX content provided' });
  }

  const id = crypto.randomUUID();
  const tmpDir = path.join(os.tmpdir(), `latex-${id}`);
  const texFile = path.join(tmpDir, 'resume.tex');
  const pdfFile = path.join(tmpDir, 'resume.pdf');
  const logFile = path.join(tmpDir, 'resume.log');

  try {
    fs.mkdirSync(tmpDir, { recursive: true });
    fs.writeFileSync(texFile, latex, 'utf-8');

    const runPdflatex = () =>
      new Promise((resolve, reject) => {
        const cmd = `pdflatex -interaction=nonstopmode -output-directory="${tmpDir}" "${texFile}"`;
        exec(cmd, { timeout: 30000 }, (error, stdout, stderr) => {
          if (error && !fs.existsSync(pdfFile)) {
            let detail = stderr || stdout || error.message;
            if (fs.existsSync(logFile)) {
              const log = fs.readFileSync(logFile, 'utf-8');
              const errors = log
                .split('\n')
                .filter((l) => l.startsWith('!') || l.includes('Error'))
                .slice(0, 10)
                .join('\n');
              if (errors) detail = errors;
            }
            reject(new Error(detail));
          } else {
            resolve();
          }
        });
      });

    await runPdflatex();
    await runPdflatex();

    if (!fs.existsSync(pdfFile)) {
      return res.status(500).json({ error: 'PDF file was not generated' });
    }

    const pdfBuffer = fs.readFileSync(pdfFile);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', 'attachment; filename=resume.pdf');
    res.send(pdfBuffer);
  } catch (err) {
    console.error('Compilation error:', err.message);
    res.status(500).json({ error: err.message });
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch (_) {}
  }
});

app.listen(PORT, () => {
  console.log(`LaTeX compile server running on http://localhost:${PORT}`);
});
