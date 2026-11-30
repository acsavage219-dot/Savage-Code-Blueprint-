const express = require('express');
const path = require('path');
const { GoogleGenAI } = require('@google/genai');

const app = express();
const PORT = process.env.PORT || 8080;

app.use(express.json({ limit: '25mb' }));
app.use(express.static(path.join(__dirname, 'public')));

const ai = process.env.GEMINI_API_KEY
  ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY })
  : null;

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
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured.' });
    }

    const { trackNotes, daw, audioBase64, audioMimeType, audioFileName } = req.body || {};
    const targetDaw = daw || 'BandLab';
    const notes = trackNotes || 'Cinematic luxury funk groove with warm analog bass and layered vocal harmonies.';

    const promptText = `You are The Savage Code Blueprint studio engine. Target DAW: ${targetDaw}.
Track / Vibe / Vocal Notes: "${notes}"
${audioFileName ? `Uploaded / compressed audio file: ${audioFileName}` : 'No audio file uploaded; generate from notes.'}

Return ONLY valid JSON with these exact four string keys (no markdown fences):
{
  "instrumentation": "Detailed ${targetDaw} instrument patches, synth/bass presets, drum groove, and EQ/compression settings.",
  "midiChords": "Key, BPM, chord progression, MIDI note ideas, bassline pattern, and groove feel.",
  "leadVocal": "Lead vocal chain in ${targetDaw} (mic/preamp character, EQ cuts/boosts, compression settings, saturation, and delay/reverb sends).",
  "harmonyPatch": "Background & harmony vocal stack arrangement (voicing intervals, stereo panning, formant/EQ separation, and spatial FX)."
}`;

    const contents = [promptText];
    if (audioBase64 && audioMimeType) {
      contents.push({
        inlineData: {
          mimeType: audioMimeType,
          data: audioBase64
        }
      });
    }

    const response = await ai.models.generateContent({
      model: 'gemini-2.5-flash',
      contents,
      config: { responseMimeType: 'application/json' }
    });

    const parsed = JSON.parse(response.text || '{}');
    res.json({
      cards: {
        instrumentation: parsed.instrumentation || 'No instrumentation details returned.',
        midiChords: parsed.midiChords || 'No MIDI/chord details returned.',
        leadVocal: parsed.leadVocal || 'No lead vocal patch returned.',
        harmonyPatch: parsed.harmonyPatch || 'No harmony patch returned.'
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);
});
