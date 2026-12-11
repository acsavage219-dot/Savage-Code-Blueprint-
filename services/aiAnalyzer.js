const fs = require('fs');
const { GoogleGenAI, Type } = require('@google/genai');

const blueprintSchema = {
  type: Type.OBJECT,
  properties: {
    trackIdentity: {
      type: Type.OBJECT,
      properties: {
        titleGuess: { type: Type.STRING },
        bpm: { type: Type.NUMBER },
        musicalKey: { type: Type.STRING },
        timeSignature: { type: Type.STRING },
        genreVibe: { type: Type.STRING },
        sonicSummary: { type: Type.STRING }
      },
      required: ['titleGuess', 'bpm', 'musicalKey', 'timeSignature', 'genreVibe', 'sonicSummary']
    },
    midiAndChords: {
      type: Type.OBJECT,
      properties: {
        chordProgression: { type: Type.ARRAY, items: { type: Type.STRING } },
        basslineNotes: { type: Type.STRING },
        melodyHookNotes: { type: Type.STRING },
        drumGroovePattern: { type: Type.STRING }
      },
      required: ['chordProgression', 'basslineNotes', 'melodyHookNotes', 'drumGroovePattern']
    },
    instrumentationPatches: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          role: { type: Type.STRING },
          instrumentName: { type: Type.STRING },
          dawPresetMatch: { type: Type.STRING },
          synthOrSoundDesign: { type: Type.STRING },
          eqAndMixNotes: { type: Type.STRING }
        },
        required: ['role', 'instrumentName', 'dawPresetMatch', 'synthOrSoundDesign', 'eqAndMixNotes']
      }
    },
    leadVocalChain: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          stepOrder: { type: Type.NUMBER },
          effectType: { type: Type.STRING },
          dawStockPlugin: { type: Type.STRING },
          exactSettings: { type: Type.STRING },
          engineeringPurpose: { type: Type.STRING }
        },
        required: ['stepOrder', 'effectType', 'dawStockPlugin', 'exactSettings', 'engineeringPurpose']
      }
    },
    harmonyAndAdlibChain: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          layerName: { type: Type.STRING },
          panningAndWidth: { type: Type.STRING },
          dawStockPlugin: { type: Type.STRING },
          exactSettings: { type: Type.STRING }
        },
        required: ['layerName', 'panningAndWidth', 'dawStockPlugin', 'exactSettings']
      }
    },
    masteringAndTranslation: {
      type: Type.OBJECT,
      properties: {
        targetLufs: { type: Type.STRING },
        truePeakCeiling: { type: Type.STRING },
        stereoWidthTip: { type: Type.STRING },
        humanizationTip: { type: Type.STRING },
        dspValues: {
          type: Type.OBJECT,
          properties: {
            highpassHz: { type: Type.NUMBER },
            deessHz: { type: Type.NUMBER },
            compThresholdDb: { type: Type.NUMBER },
            compRatio: { type: Type.NUMBER },
            airShelfGainDb: { type: Type.NUMBER },
            wetMix: { type: Type.NUMBER }
          },
          required: ['highpassHz', 'deessHz', 'compThresholdDb', 'compRatio', 'airShelfGainDb', 'wetMix']
        }
      },
      required: ['targetLufs', 'truePeakCeiling', 'stereoWidthTip', 'humanizationTip', 'dspValues']
    }
  },
  required: [
    'trackIdentity',
    'midiAndChords',
    'instrumentationPatches',
    'leadVocalChain',
    'harmonyAndAdlibChain',
    'masteringAndTranslation'
  ]
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function parseJsonSafe(rawText) {
  const cleaned = String(rawText || '')
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  return JSON.parse(cleaned);
}

async function callGeminiWithRetry(ai, requestPayload, maxAttempts = 3) {
  let lastError;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await ai.models.generateContent(requestPayload);
    } catch (err) {
      lastError = err;
      const msg = String(err && err.message ? err.message : err);
      const isTransient =
        msg.includes('503') ||
        msg.includes('UNAVAILABLE') ||
        msg.includes('overloaded') ||
        msg.includes('429') ||
        msg.includes('RESOURCE_EXHAUSTED');

      if (!isTransient || attempt === maxAttempts) {
        throw err;
      }
      await sleep(attempt * 1200);
    }
  }
  throw lastError;
}

async function analyzeTrackBlueprint({ audioPath, mimeType, targetDaw, focusMode, originalName }) {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured on the server.');
  }

  const ai = new GoogleGenAI({ apiKey });
  const audioBuffer = fs.readFileSync(audioPath);
  const base64Audio = audioBuffer.toString('base64');

  const dawGuidanceMap = {
    BandLab: 'Map every plugin explicitly to BandLab Studio stock effects (Graphic EQ, Visual EQ, DeEsser, TechLab BA2A, FBK Compressor, D-Delay, Studio Reverb, Vocal Verb, Vocal Enhancer, AutoPitch, Noise Gate, Timestretch) and BandLab virtual instruments.',
    'FL Studio': 'Map plugins to FL Studio stock tools (Fruity Parametric EQ 2, Maximus, Fruity Limiter, Fruity Convolver, Fruity Delay 3, Pitcher, FLEX, Sytrus, 3x Osc).',
    'Logic Pro': 'Map plugins to Logic Pro stock tools (Channel EQ, Compressor with Studio VCA/FET models, DeEsser 2, ChromaVerb, Stereo Delay, Alchemy, Retro Synth, ES2).',
    'Ableton Live': 'Map plugins to Ableton Live stock tools (EQ Eight, Glue Compressor, Compressor, Hybrid Reverb, Echo, Wavetable, Operator, Drift).',
    GarageBand: 'Map plugins to GarageBand stock tools (Visual EQ, Compressor, DeEsser, Track Reverb, Tape Delay, Alchemy Synth).'
  };

  const dawInstruction = dawGuidanceMap[targetDaw] || dawGuidanceMap.BandLab;

  const prompt = `
You are an elite music producer, sound designer, and mix engineer creating a complete Audio-to-DAW Remake & Vocal Blueprint for "${originalName}".
Target DAW: ${targetDaw}
Analysis Focus: ${focusMode}

Instructions:
1. Analyze the audio's tempo (BPM), musical key, chord progression, bassline, drums, synth/instrument textures, and vocal production.
2. ${dawInstruction}
3. Provide exact, actionable knob settings (Hz, dB, ms, ratios, panning percentages, and MIDI note names) so the producer can rebuild the track and vocal chain from scratch in ${targetDaw}.
4. For dspValues, provide clean numeric targets:
   - highpassHz: between 60 and 120
   - deessHz: strictly between 4500 and 5800
   - compThresholdDb: between -24 and -12
   - compRatio: between 2.5 and 5.0
   - airShelfGainDb: between 1.0 and 4.5
   - wetMix: between 0.08 and 0.22
`;

  const response = await callGeminiWithRetry(ai, {
    model: 'gemini-4-hydrogen',
    contents: [
      {
        role: 'user',
        parts: [
          {
            inlineData: {
              mimeType,
              data: base64Audio
            }
          },
          { text: prompt }
        ]
      }
    ],
    config: {
      responseMimeType: 'application/json',
      responseSchema: blueprintSchema
    }
  });

  const rawText = response && response.text;
  if (!rawText) {
    throw new Error('Gemini 4 Hydrogen returned an empty response.');
  }

  return parseJsonSafe(rawText);
}

module.exports = { analyzeTrackBlueprint };
