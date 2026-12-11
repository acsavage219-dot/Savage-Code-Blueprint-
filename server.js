const express = require('express');
const cors = require('cors');
const multer = require('multer');
const fs = require('fs');
const path = require('path');
const { analyzeTrackBlueprint } = require('./services/aiAnalyzer');
const { normalizeAudioForAI, renderVocalPreview } = require('./services/audioProcessor');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// Use Render's ephemeral /tmp directory so disk storage never fills up
const upload = multer({
  dest: '/tmp/savage-uploads/',
  limits: { fileSize: 35 * 1024 * 1024 } // 35MB max raw upload before optimization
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

// Health and config endpoint (never exposes raw API keys)
app.get('/api/config', (req, res) => {
  res.json({
    appName: 'The Savage Code Blueprint',
    owner: 'Fanatic Fashions LLC',
    model: 'gemini-4-hydrogen',
    apiReady: Boolean(process.env.GEMINI_API_KEY),
    supportedDaws: ['BandLab', 'FL Studio', 'Logic Pro', 'Ableton Live', 'GarageBand']
  });
});

// Core Audio-to-DAW Blueprint Analysis Endpoint
app.post('/api/analyze', upload.single('audio'), async (req, res) => {
  const tempFiles = [];
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is missing in server environment variables.'
      });
    }

    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded.' });
    }

    tempFiles.push(req.file.path);
    const targetDaw = req.body.daw || 'BandLab';
    const focusMode = req.body.focusMode || 'Full Track & Vocal Blueprint';

    // Standardize audio via FFmpeg (mono 24kHz MP3, capped at 90s for fast inference on Render free tier)
    const optimizedPath = `${req.file.path}_ai_opt.mp3`;
    await normalizeAudioForAI(req.file.path, optimizedPath);
    tempFiles.push(optimizedPath);

    const blueprint = await analyzeTrackBlueprint({
      audioPath: optimizedPath,
      mimeType: 'audio/mp3',
      targetDaw,
      focusMode,
      originalName: req.file.originalname
    });

    res.json({
      success: true,
      targetDaw,
      blueprint
    });
  } catch (err) {
    console.error('Blueprint analysis error:', err);
    res.status(500).json({
      error: err.message || 'Failed to analyze track blueprint.'
    });
  } finally {
    cleanupFiles(tempFiles);
  }
});

// Real FFmpeg DSP Vocal/Mix Preview Renderer
app.post('/api/process-preview', upload.single('audio'), async (req, res) => {
  const tempFiles = [];
  try {
    if (!req.file) {
      return res.status(400).json({ error: 'No audio file uploaded for DSP preview.' });
    }
    tempFiles.push(req.file.path);

    let dspParams = {};
    if (req.body.dspParams) {
      try {
        dspParams = JSON.parse(req.body.dspParams);
      } catch (e) {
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
    stream.on('error', () => cleanupFiles(tempFiles));
  } catch (err) {
    console.error('DSP preview error:', err);
    cleanupFiles(tempFiles);
    res.status(500).json({ error: err.message || 'FFmpeg processing failed.' });
  }
});

// Fallback to SPA index.html
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`The Savage Code Blueprint running on port ${PORT}`);
});
