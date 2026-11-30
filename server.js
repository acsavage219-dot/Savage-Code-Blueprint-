// Small Node.js backend. Keep your Gemini API key on the server; never put it in app.js.
const express = require("express");
const multer = require("multer");
const path = require("path");

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 } // Selected 15-second mono WAV is normally well below this.
});

app.use(express.static(__dirname));

app.post("/api/blueprint", upload.single("audio"), async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "The server is missing GEMINI_API_KEY." });
    }
    // Small Node.js backend. Keep your Gemini API key on the server; never put it in app.js.
const express = require("express");
const multer = require("multer");
const path = require("path");

const app = express();
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 3 * 1024 * 1024 } // Selected 15-second mono WAV is normally well below this.
});

app.use(express.static(__dirname));

app.post("/api/blueprint", upload.single("audio"), async (req, res) => {
  try {
    if (!process.env.GEMINI_API_KEY) {
      return res.status(500).json({ error: "The server is missing GEMINI_API_KEY." });
    }
    if (!req.file) return res.status(400).json({ error: "No selected audio clip was received." });
const daw = String(req.body.daw || "BandLab").slice(0, 40);

    const clipStart = Number(req.body.clipStart || 0);

    const clipEnd = Number(req.body.clipEnd || 0);

    if (!Number.isFinite(clipStart) || !Number.isFinite(clipEnd) || clipEnd <= clipStart || clipEnd - clipStart > 15.1) {

      return res.status(400).json({ error: "The selected clip must be 15 seconds or shorter." });

    }

    const prompt = `

You are an expert music producer, audio analyst, and DAW-specific production instructor.
Your job is to analyze ONLY the supplied audio clip and create a detailed, practical production blueprint that helps the user understand, recreate, improve, and produce the sounds they hear inside ${daw}.

The clip is from ${clipStart.toFixed(1)}s to ${clipEnd.toFixed(1)}s of the full track.

IMPORTANT:
Do not provide a generic song review.
Do not simply describe what the music sounds like.
Translate what is audible into specific production instructions that someone can follow inside their DAW.

Return valid JSON only, using this exact structure:

{
  "overview": "A concise but useful description of the audible style, groove, arrangement, instrumentation, sound character, and energy.",
  "tempo_bpm": "Estimated BPM as a number or 'uncertain'",
  "key_estimate": "Estimated musical key or 'uncertain'",
  "cards": [
    {
      "title": "Drums and Percussion",
      "category": "Rhythm",
      "summary": "Describe the audible drum and percussion arrangement, groove, sound selection, and rhythmic character.",
      "steps": [
        "Give specific, numbered instructions for recreating the audible drum pattern.",
        "Identify kick, snare, clap, hi-hat, open hat, percussion, fills, and rhythmic variations when audible.",
        "Explain the placement, timing, velocity, and pattern variations where they can reasonably be identified."
      ],
      "stock_tool": "Name an actual built-in tool, instrument, or sampler available in ${daw}.",
      "settings": {
        "starting_point": "Give practical starting settings, pattern details, or values where reasonably identifiable."
      }
    },
    {
      "title": "Bass and Low End",
      "category": "Low End",
      "summary": "Describe the bass sound, its relationship with the kick, its rhythm, tone, and role in the arrangement.",
      "steps": [
        "Explain how to recreate the bass part.",
        "Describe the sound source and synthesis approach when identifiable.",
        "Explain how the bass should interact with the kick.",
        "Provide practical instructions for shaping the low end."
      ],
      "stock_tool": "Name an actual built-in instrument or tool available in ${daw}.",
      "settings": {
        "starting_point": "Provide conservative starting settings for the sound and processing."
      }
    },
    {
      "title": "Melody, Chords and Instrumentation",
      "category": "Musical Elements",
      "summary": "Describe the audible melodic, harmonic, and instrumental elements.",
      "steps": [
        "Identify the main musical elements that can actually be heard.",
        "Explain how to recreate the main melody, chords, or musical motif.",
        "Include MIDI note or chord information only when it can be reasonably identified.",
        "Describe the rhythm, note lengths, voicing, and arrangement of the musical elements.",
        "Explain how to layer or arrange the sounds to achieve a similar result."
      ],
      "stock_tool": "Name an actual built-in instrument available in ${daw}.",
      "settings": {
        "starting_point": "Provide practical sound-design or instrument settings."
      }
    },
    {
      "title": "Effects and Sound Design",
      "category": "Sound Design",
      "summary": "Describe the audible effects, textures, transitions, atmosphere, and sound-design elements.",
      "steps": [
        "Identify audible effects such as reverb, delay, distortion, filtering, modulation, and transitions.",
        "Explain how to recreate the effects using built-in tools.",
        "Provide the order of effects in the signal chain when appropriate.",
        "Explain any audible automation, movement, or transitions."
      ],
      "stock_tool": "Name actual built-in effects available in ${daw}.",
      "settings": {
        "starting_point": "Give practical starting settings without pretending they are exact measurements."
      }
    },
    {
      "title": "Mixing and Final Production",
      "category": "Mix",
      "summary": "Describe the audible balance, stereo image, dynamics, clarity, depth, and overall mix character.",
      "steps": [
        "Explain how to balance the drums, bass, instruments, and other audible elements.",
        "Give practical EQ instructions based on what can actually be heard.",
        "Explain compression or sidechain processing only where appropriate.",
        "Describe stereo placement and depth where identifiable.",
        "Provide a practical final mix and export preparation process."
      ],
      "stock_tool": "Name actual built-in mixing tools available in ${daw}.",
      "settings": {
        "starting_point": "Provide conservative starting settings and explain that they should be adjusted by ear."
      }
    }
  ]
}

DAW-SPECIFIC REQUIREMENTS:

Use the selected DAW (${daw}) throughout the instructions.

For FL Studio:
Use actual FL Studio stock tools such as FLEX, 3xOSC, Sytrus, Fruity Parametric EQ 2, Fruity Reeverb 2, Fruity Delay 3, Fruity Limiter, Maximus, and the Channel Rack where appropriate.

For Ableton Live:
Use actual Ableton stock tools such as Simpler, Sampler, Operator, Wavetable, Drum Rack, EQ Eight, Compressor, Reverb, Delay, Saturator, and Auto Filter where appropriate.

For Logic Pro:
Use actual Logic stock tools such as Quick Sampler, Drum Machine Designer, Alchemy, Retro Synth, Channel EQ, Compressor, Space Designer, ChromaVerb, and Step Sequencer where appropriate.

For BandLab:
Use actual BandLab built-in instruments, drum machines, effects, and mixing controls. Do not recommend plugins that require a separate paid installation.

For GarageBand:
Use actual GarageBand stock instruments, Drummer, Beat Sequencer, EQ, compression, reverb, delay, and available built-in effects.

For any other DAW:
Use only tools that are genuinely available in the selected DAW. If you cannot confidently identify a stock tool, say so instead of inventing one.

PRODUCTION BLUEPRINT RULES:

1. Be detailed, specific, and actionable.
2. Give instructions in the order someone would actually follow them.
3. Explain how to recreate the audible sound, not just what the sound is.
4. Include specific rhythmic patterns, note placements, and musical details when they can reasonably be identified.
5. Include practical starting values for relevant parameters, such as EQ frequency, gain, attack, release, ratio, reverb decay, delay timing, filter cutoff, and oscillator settings.
6. Never present estimated settings as exact measurements from the recording.
7. Use only built-in or stock tools available in the selected DAW.
8. Do not invent instruments, sounds, effects, lyrics, or musical parts that are not audible.
9. Do not claim to have analyzed portions of the full track that were not supplied.
10. If tempo, key, notes, chords, or sound sources cannot be confidently identified, label them as estimates or uncertain.
11. Distinguish between what is directly audible and what is a suggested production method.
12. Avoid vague instructions such as "make it sound professional," "add some punch," or "make it bigger" without explaining exactly how.
13. Do not overload the user with unnecessary theory. Explain technical steps in practical language.
14. Make every production card useful on its own.
15. Return valid JSON only. Do not include markdown, introductory text, or explanations outside the JSON.
`;

const body = {
  contents: [{
    parts: [
      { text: prompt },
      {
        inline_data: {
          mime_type: req.file.mimetype || "audio/wav",
          data: req.file.buffer.toString("base64")
        }
      }
    ]
  }],
  generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.25,
        maxOutputTokens: 1800
      }
    };

    const model = process.env.GEMINI_MODEL || "gemini-2.32-hydrogen";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const aiResponse = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await aiResponse.json();
    if (!aiResponse.ok) {
      const message = result?.error?.message || "looks like im not able to process your clip, im in the bathroom right now, gimme 10 mins brb.";
      return res.status(aiResponse.status).json({ error: message });
    }
    const raw = result?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    let blueprint;
    try {
      blueprint = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim());
    } catch {
      return res.status(502).json({ error: "The AI response was not valid JSON. lets try it one mo time." });
    }
    res.json({ blueprint });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "The server could not generate the blueprint." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Savage Blueprint Studio running at http://localhost:${port}`));

IMPORTANT:
Do not provide a generic song review.
Do not simply describe what the music sounds like.
Translate what is audible into specific production instructions that someone can follow inside their DAW.

Return valid JSON only, using this exact structure:

{
  "overview": "A concise but useful description of the audible style, groove, arrangement, instrumentation, sound character, and energy.",
  "tempo_bpm": "Estimated BPM as a number or 'uncertain'",
  "key_estimate": "Estimated musical key or 'uncertain'",
  "cards": [
    {
      "title": "Drums and Percussion",
      "category": "Rhythm",
      "summary": "Describe the audible drum and percussion arrangement, groove, sound selection, and rhythmic character.",
      "steps": [
        "Give specific, numbered instructions for recreating the audible drum pattern.",
        "Identify kick, snare, clap, hi-hat, open hat, percussion, fills, and rhythmic variations when audible.",
        "Explain the placement, timing, velocity, and pattern variations where they can reasonably be identified."
      ],
      "stock_tool": "Name an actual built-in tool, instrument, or sampler available in ${daw}.",
      "settings": {
        "starting_point": "Give practical starting settings, pattern details, or values where reasonably identifiable."
      }
    },
    {
      "title": "Bass and Low End",
      "category": "Low End",
      "summary": "Describe the bass sound, its relationship with the kick, its rhythm, tone, and role in the arrangement.",
      "steps": [
        "Explain how to recreate the bass part.",
        "Describe the sound source and synthesis approach when identifiable.",
        "Explain how the bass should interact with the kick.",
        "Provide practical instructions for shaping the low end."
      ],
      "stock_tool": "Name an actual built-in instrument or tool available in ${daw}.",
      "settings": {
        "starting_point": "Provide conservative starting settings for the sound and processing."
      }
    },
    {
      "title": "Melody, Chords and Instrumentation",
      "category": "Musical Elements",
      "summary": "Describe the audible melodic, harmonic, and instrumental elements.",
      "steps": [
        "Identify the main musical elements that can actually be heard.",
        "Explain how to recreate the main melody, chords, or musical motif.",
        "Include MIDI note or chord information only when it can be reasonably identified.",
        "Describe the rhythm, note lengths, voicing, and arrangement of the musical elements.",
        "Explain how to layer or arrange the sounds to achieve a similar result."
      ],
      "stock_tool": "Name an actual built-in instrument available in ${daw}.",
      "settings": {
        "starting_point": "Provide practical sound-design or instrument settings."
      }
    },
    {
      "title": "Effects and Sound Design",
      "category": "Sound Design",
      "summary": "Describe the audible effects, textures, transitions, atmosphere, and sound-design elements.",
      "steps": [
        "Identify audible effects such as reverb, delay, distortion, filtering, modulation, and transitions.",
        "Explain how to recreate the effects using built-in tools.",
        "Provide the order of effects in the signal chain when appropriate.",
        "Explain any audible automation, movement, or transitions."
      ],
      "stock_tool": "Name actual built-in effects available in ${daw}.",
      "settings": {
        "starting_point": "Give practical starting settings without pretending they are exact measurements."
      }
    },
    {
      "title": "Mixing and Final Production",
      "category": "Mix",
      "summary": "Describe the audible balance, stereo image, dynamics, clarity, depth, and overall mix character.",
      "steps": [
        "Explain how to balance the drums, bass, instruments, and other audible elements.",
        "Give practical EQ instructions based on what can actually be heard.",
        "Explain compression or sidechain processing only where appropriate.",
        "Describe stereo placement and depth where identifiable.",
        "Provide a practical final mix and export preparation process."
      ],
      "stock_tool": "Name actual built-in mixing tools available in ${daw}.",
      "settings": {
        "starting_point": "Provide conservative starting settings and explain that they should be adjusted by ear."
      }
    }
  ]
}

DAW-SPECIFIC REQUIREMENTS:

Use the selected DAW (${daw}) throughout the instructions.

For FL Studio:
Use actual FL Studio stock tools such as FLEX, 3xOSC, Sytrus, Fruity Parametric EQ 2, Fruity Reeverb 2, Fruity Delay 3, Fruity Limiter, Maximus, and the Channel Rack where appropriate.

For Ableton Live:
Use actual Ableton stock tools such as Simpler, Sampler, Operator, Wavetable, Drum Rack, EQ Eight, Compressor, Reverb, Delay, Saturator, and Auto Filter where appropriate.

For Logic Pro:
Use actual Logic stock tools such as Quick Sampler, Drum Machine Designer, Alchemy, Retro Synth, Channel EQ, Compressor, Space Designer, ChromaVerb, and Step Sequencer where appropriate.

For BandLab:
Use actual BandLab built-in instruments, drum machines, effects, and mixing controls. Do not recommend plugins that require a separate paid installation.

For GarageBand:
Use actual GarageBand stock instruments, Drummer, Beat Sequencer, EQ, compression, reverb, delay, and available built-in effects.

For any other DAW:
Use only tools that are genuinely available in the selected DAW. If you cannot confidently identify a stock tool, say so instead of inventing one.

PRODUCTION BLUEPRINT RULES:

1. Be detailed, specific, and actionable.
2. Give instructions in the order someone would actually follow them.
3. Explain how to recreate the audible sound, not just what the sound is.
4. Include specific rhythmic patterns, note placements, and musical details when they can reasonably be identified.
5. Include practical starting values for relevant parameters, such as EQ frequency, gain, attack, release, ratio, reverb decay, delay timing, filter cutoff, and oscillator settings.
6. Never present estimated settings as exact measurements from the recording.
7. Use only built-in or stock tools available in the selected DAW.
8. Do not invent instruments, sounds, effects, lyrics, or musical parts that are not audible.
9. Do not claim to have analyzed portions of the full track that were not supplied.
10. If tempo, key, notes, chords, or sound sources cannot be confidently identified, label them as estimates or uncertain.
11. Distinguish between what is directly audible and what is a suggested production method.
12. Avoid vague instructions such as "make it sound professional," "add some punch," or "make it bigger" without explaining exactly how.
13. Do not overload the user with unnecessary theory. Explain technical steps in practical language.
14. Make every production card useful on its own.
15. Return valid JSON only. Do not include markdown, introductory text, or explanations outside the JSON.
`;

const body = {
  contents: [{
    parts: [
      { text: prompt },
      {
        inline_data: {
          mime_type: req.file.mimetype || "audio/wav",
          data: req.file.buffer.toString("base64")
        }
      }
    ]
  }],
  generationConfig: {
        responseMimeType: "application/json",
        temperature: 0.25,
        maxOutputTokens: 1800
      }
    };

    const model = process.env.GEMINI_MODEL || "gemini-2.32-hydrogen";
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`;
    const aiResponse = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const result = await aiResponse.json();
    if (!aiResponse.ok) {
      const message = result?.error?.message || "looks like im not able to process your clip, im in the bathroom right now, gimme 10 mins brb.";
      return res.status(aiResponse.status).json({ error: message });
    }
    const raw = result?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    let blueprint;
    try {
      blueprint = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim());
    } catch {
      return res.status(502).json({ error: "The AI response was not valid JSON. lets try it one mo time." });
    }
    res.json({ blueprint });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "The server could not generate the blueprint." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Savage Blueprint Studio running at http://localhost:${port}`));
