const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { analyzeTrackBlueprint } = require('./services/aiAnalyzer');
const { normalizeAudioForAI, renderVocalPreview } = require('./services/audioProcessor');

const app = express();
const PORT = process.env.PORT || 3000;
const UPLOAD_DIR = '/tmp/savage-uploads';

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const upload = multer({
  dest: UPLOAD_DIR,
  limits: { fileSize: 35 * 1024 * 1024 }
});

function cleanupFiles(filePaths) {
  for (const fp of filePaths) {
    if (fp && fs.existsSync(fp)) {
      try {
        fs.unlinkSync(fp);
      } catch (err) {
        console.warn(`Cleanup warning for ${fp}:`, err.message);
      }
    }
  }
}

app.get('/api/health', (req, res) => {
  res.json({
    ok: true,
    service: 'The Savage Code Blueprint',
    apiKeyConfigured: Boolean(process.env.GEMINI_API_KEY)
  });
});

app.get('/api/config', (req, res) => {
  res.json({
    appName: 'The Savage Code Blueprint',
    owner: 'Fanatic Fashions LLC',
    model: 'gemini-4-hydrogen',
    apiReady: Boolean(process.env.GEMINI_API_KEY),
    supportedDaws: ['BandLab', 'FL Studio', 'Logic Pro', 'Ableton Live', 'GarageBand']
  });
});

app.post('/api/analyze', upload.single('audio'), async (req, res) => {
  const tempFiles = [];
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });

    if (!process.env.GEMINI_API_KEY || !process.env.GEMINI_API_KEY.trim()) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is missing in Render Environment Variables.'
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded.' });
    }

    tempFiles.push(req.file.path);
    const targetDaw = req.body.daw || 'BandLab';
    const focusMode = req.body.focusMode || 'Full Track & Vocal Blueprint';

    const optimizedPath = `${req.file.path}_ai_opt.mp3`;
    await normalizeAudioForAI(req.file.path, optimizedPath);
    tempFiles.push(optimizedPath);

    const blueprint = await analyzeTrackBlueprint({
      audioPath: optimizedPath,
      mimeType: 'audio/mp3',
      targetDaw,
      focusMode,
      originalName: req.file.originalname || 'audio_upload.wav'
    });

    return res.json({
      success: true,
      targetDaw,
      blueprint
    });
  } catch (err) {
    console.error('Blueprint analysis error:', err);
    return res.status(500).json({
      error: err.message || 'Failed to analyze track blueprint.'
    });
  } finally {
    cleanupFiles(tempFiles);
  }
});

app.post('/api/process-preview', upload.single('audio'), async (req, res) => {
  const tempFiles = [];
  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });

    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded for DSP preview.' });
    }
    tempFiles.push(req.file.path);

    let dspParams = {};
    if (req.body.dspParams) {
      try {
        dspParams = JSON.parse(req.body.dspParams);
      } catch (_) {
        dspParams = {};
      }
    }

    const outputWavPath = `${req.file.path}_processed.wav`;
    await renderVocalPreview(req.file.path, outputWavPath, dspParams);
    tempFiles.push(outputWavPath);

    res.setHeader('Content-Type', 'audio/wav');
    res.setHeader('Content-Disposition', 'attachment; filename="Savage_Blueprint_Processed.wav"');

    const stream = fs.createReadStream(outputWavPath);
    stream.pipe(res);
    stream.on('close', () => cleanupFiles(tempFiles));
    stream.on('error', (streamErr) => {
      console.error('Stream error:', streamErr);
      cleanupFiles(tempFiles);
    });
  } catch (err) {
    console.error('DSP preview error:', err);
    cleanupFiles(tempFiles);
    return res.status(500).json({ error: err.message || 'FFmpeg processing failed.' });
  }
});

// Return JSON for unknown /api routes instead of HTML
app.use('/api', (req, res) => {
  res.status(404).json({ error: `API route not found: ${req.method} ${req.originalUrl}` });
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`The Savage Code Blueprint running on port ${PORT}`);
});
