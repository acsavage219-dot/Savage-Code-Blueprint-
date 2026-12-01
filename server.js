const express = require('express');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const PORT = process.env.PORT || 8080;

const MAX_AUDIO_BYTES = 15 * 1024 * 1024;

app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-2.5-flash';

app.get('/api/config', (req, res) => {
  res.json({
    firebase: {
      apiKey: process.env.FIREBASE_API_KEY || '',
      authDomain: process.env.FIREBASE_AUTH_DOMAIN || '',
      projectId: process.env.FIREBASE_PROJECT_ID || ''
    }
  });
});

app.post('/api/analyze', async (req, res) => {
  try {
    if (!ai) {
      return res.status(500).json({
        error: 'GEMINI_API_KEY is not configured on Render.'
      });
    }

    const {
      trackNotes,
      daw,
      audioBase64,
      audioMimeType,
      audioFileName
    } = req.body || {};

    const targetDaw = String(daw || 'BandLab').slice(0, 60);

    const notes = typeof trackNotes === 'string'
      ? trackNotes.slice(0, 10000)
      : 'Analyze the uploaded audio clip and build a stock studio remake blueprint.';

    const promptText = `You are The Savage Code Blueprint AI-to-MIDI and DAW remake engine.

Target DAW: ${targetDaw}

Measured Stats & User Notes:
"${notes}"

${audioFileName ? `Audio File: ${String(audioFileName).slice(0, 200)}` : 'No audio clip attached; analyze from stats and notes.'}

Build an actionable ${targetDaw} remake blueprint using ONLY stock instruments, real click paths, practical knob and parameter settings, numbered FX chains, and concrete musical notes and chords.

IMPORTANT ANALYSIS RULES:

- Analyze only the audio and information actually supplied.
- Do not invent instruments, presets, notes, chords, BPM, keys, or musical parts.
- Distinguish detected musical information from estimates and suggested production methods.
- If audio is not supplied, do not claim to have listened to or analyzed audio.
- If BPM, key, notes, chords, or time signature cannot be confidently determined, label them as estimates or uncertain.
- Use actual stock tools available in the selected DAW.
- Do not invent click paths or stock presets.
- Give practical settings that users can actually follow.
- Never pretend estimated settings are exact measurements.

Return ONLY valid JSON with these exact four string keys. Do not include markdown fences or text outside the JSON:

{
  "instrumentation": "List each instrument layer (Sub/Bass, Keys/Chords, Lead/Melody, Drums) with exact ${targetDaw} click path where known, stock preset name where identifiable, practical knob/dial settings, and numbered stock FX chain.",
  "midiChords": "State detected or estimated BPM, Key, Time Signature, bar-by-bar chord progression, bassline MIDI note sequence with octaves, and drum groove grid. Clearly label uncertain musical information.",
  "leadVocal": "Step-by-step ${targetDaw} lead vocal chain with actual stock effect names, practical EQ frequency cuts and boosts, compressor ratio/threshold/attack/release, saturation/de-esser where available, and delay/reverb send percentages.",
  "harmonyPatch": "Multi-layer harmony stack patch with practical interval voicings (+3rd, +5th, octave, low double), stereo L/R panning percentages, EQ carving, spatial FX chain in ${targetDaw}, and an Ear-Check Tip."
}`;

    const parts = [
      { text: promptText }
    ];

    if (audioBase64) {
      if (typeof audioBase64 !== 'string') {
        return res.status(400).json({
          error: 'Audio data must be supplied as a Base64 string.'
        });
      }

      let cleanBase64 = audioBase64;

      if (cleanBase64.startsWith('data:')) {
        const match = cleanBase64.match(/^data:([^;]+);base64,(.+)$/);

        if (!match) {
          return res.status(400).json({
            error: 'The audio Data URL is invalid.'
          });
        }

        cleanBase64 = match[2];
      }

      cleanBase64 = cleanBase64.replace(/\s/g, '');

      if (
        !cleanBase64 ||
        !/^[A-Za-z0-9+/]*={0,2}$/.test(cleanBase64) ||
        cleanBase64.length % 4 !== 0
      ) {
        return res.status(400).json({
          error: 'The audio Base64 data is invalid.'
        });
      }

      const audioBuffer = Buffer.from(cleanBase64, 'base64');

      if (!audioBuffer.length) {
        return res.status(400).json({
          error: 'The uploaded audio file is empty.'
        });
      }

      if (audioBuffer.length > MAX_AUDIO_BYTES) {
        return res.status(413).json({
          error: 'The audio file must be 15 MB or smaller.'
        });
      }

      const mimeType = String(audioMimeType || '')
        .split(';')[0]
        .trim()
        .toLowerCase();

      const supportedAudioTypes = [
        'audio/wav',
        'audio/x-wav',
        'audio/mp3',
        'audio/mpeg',
        'audio/aiff',
        'audio/aac',
        'audio/ogg',
        'audio/flac',
        'audio/mp4'
      ];

      if (!supportedAudioTypes.includes(mimeType)) {
        return res.status(400).json({
          error: 'Unsupported audio format. Please upload WAV, MP3, AIFF, AAC, OGG, FLAC, or MP4 audio.'
        });
      }

      parts.push({
        inlineData: {
          mimeType,
          data: cleanBase64
        }
      });
    }

    const response = await ai.models.generateContent({
      model: GEMINI_MODEL,
      contents: [
        {
          role: 'user',
          parts
        }
      ],
      config: {
        responseMimeType: 'application/json',
        temperature: 0.25,
        maxOutputTokens: 4000
      }
    });

    const rawText = (response.text || '')
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    if (!rawText) {
      return res.status(502).json({
        error: 'The AI returned an empty response. Please try again.'
      });
    }

    let parsed;

    try {
      parsed = JSON.parse(rawText);
    } catch (parseError) {
      console.error('Gemini returned invalid JSON:', rawText);

      return res.status(502).json({
        error: 'The AI response was not valid JSON. Please try again.'
      });
    }

    res.json({
      cards: {
        instrumentation: parsed.instrumentation || 'No instrumentation details returned.',
        midiChords: parsed.midiChords || 'No MIDI/chord details returned.',
        leadVocal: parsed.leadVocal || 'No lead vocal patch returned.',
        harmonyPatch: parsed.harmonyPatch || 'No harmony patch returned.'
      }
    });

  } catch (err) {
    console.error('Blueprint generation error:', err);

    res.status(500).json({
      error: err.message || 'Server error generating blueprint.'
    });
  }
});

// Frontend fallback.
app.use((req, res, next) => {
  if (req.method !== 'GET' || req.path.startsWith('/api/')) {
    return next();
  }

  res.sendFile(
    path.join(__dirname, 'public', 'index.html'),
    (err) => {
      if (err) next(err);
    }
  );
});

app.use((req, res) => {
  res.status(404).json({
    error: 'The requested route was not found.'
  });
});

app.listen(PORT, () => {
  console.log(`Savage Code Blueprint server listening on port ${PORT}`);
});
