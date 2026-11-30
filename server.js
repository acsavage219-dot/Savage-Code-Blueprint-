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
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on Render.' });
    }

    const { trackNotes, daw, audioBase64, audioMimeType, audioFileName } = req.body || {};
    const targetDaw = daw || 'BandLab';
    const notes = trackNotes || 'Analyze the uploaded audio clip and build a stock studio remake blueprint.';

    const promptText = `You are The Savage Code Blueprint AI-to-MIDI and DAW remake engine.
Target DAW: ${targetDaw}
Measured Stats & User Notes: "${notes}"
${audioFileName ? `Audio File: ${audioFileName}` : 'No audio clip attached; analyze from stats and notes.'}

Build an actionable ${targetDaw} remake blueprint using ONLY stock instruments, real click paths, exact knob/parameter settings, numbered FX chains, and concrete musical notes/chords.
Return ONLY valid JSON with these exact four string keys (no markdown fences):
{
  "instrumentation": "List each instrument layer (Sub/Bass, Keys/Chords, Lead/Melody, Drums) with exact ${targetDaw} click path, stock preset name, knob/dial settings, and numbered stock FX chain.",
  "midiChords": "State detected BPM, Key, Time Signature, bar-by-bar chord progression (e.g., Bar 1-2: Cm9 | Bar 3-4: Fm7), bassline MIDI note sequence with octaves (e.g., C2 -> G2 -> Bb2 -> F2), and drum groove grid.",
  "leadVocal": "Step-by-step ${targetDaw} lead vocal chain with exact stock effect names/presets, HPF/EQ frequency cuts and boosts, compressor ratio/threshold/attack/release, saturation/de-esser, and delay/reverb send percentages.",
  "harmonyPatch": "Multi-layer harmony stack patch: exact interval voicings (+3rd, +5th, octave, low double), stereo L/R panning percentages, EQ carving, spatial FX chain in ${targetDaw}, and an Ear-Check Tip."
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
      model: 'gemini-4-hydrogen',
      contents,
      config: { responseMimeType: 'application/json' }
    });

    const rawText = (response.text || '{}')
      .replace(/^```json\s*/i, '')
      .replace(/```\s*$/i, '')
      .trim();

    const parsed = JSON.parse(rawText);
    res.json({
      cards: {
        instrumentation: parsed.instrumentation || 'No instrumentation details returned.',
        midiChords: parsed.midiChords || 'No MIDI/chord details returned.',
        leadVocal: parsed.leadVocal || 'No lead vocal patch returned.',
        harmonyPatch: parsed.harmonyPatch || 'No harmony patch returned.'
      }
    });
  } catch (err) {
    res.status(500).json({ error: err.message || 'Server error generating blueprint.' });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`Server listening on ${PORT}`);
});
