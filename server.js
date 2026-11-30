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

    const prompt = `You are a precise music-production assistant. Analyze ONLY the supplied audio clip and create practical Studio Patch Cards for ${daw}.
The clip is from ${clipStart.toFixed(1)}s to ${clipEnd.toFixed(1)}s of the full track.
Return valid JSON only, with this shape:
{
 "overview":"short description of audible style, groove, arrangement and energy",
 "tempo_bpm":"number or 'uncertain'",
 "key_estimate":"key or 'uncertain'",
 "cards":[
  {"title":"Drums","category":"Rhythm","summary":"what you hear and what to improve","steps":["specific numbered action written as a step","next action"],"stock_tool":"an actual stock tool available in ${daw}","settings":{"parameter":"starting value"}},
  {"title":"Bass","category":"Low end","summary":"...","steps":["..."],"stock_tool":"...","settings":{"...":"..."}},
  {"title":"Music and texture","category":"Instruments","summary":"...","steps":["..."],"stock_tool":"...","settings":{"...":"..."}},
  {"title":"Mix and effects","category":"Mix","summary":"...","steps":["..."],"stock_tool":"...","settings":{"...":"..."}}
 ]
}
Rules: be specific, only give factual information, actionable, and honest. Do not invent sounds that are not audible. Clearly label uncertain tempo/key. Use only built-in/stock tools and effects for the chosen DAW. Give conservative starting settings, not false precision. Avoid generic advice. Do not hallucinate, Do not claim you measured the full track.`;

    const body = {
      contents: [{
        parts: [
          { text: prompt },
          { inline_data: { mime_type: req.file.mimetype || "audio/wav", data: req.file.buffer.toString("base64") } }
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
      const message = result?.error?.message || "The AI provider could not process this clip.";
      return res.status(aiResponse.status).json({ error: message });
    }
    const raw = result?.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("") || "";
    let blueprint;
    try {
      blueprint = JSON.parse(raw.replace(/^```json\s*/i, "").replace(/```$/i, "").trim());
    } catch {
      return res.status(502).json({ error: "The AI response was not valid JSON. Please try again." });
    }
    res.json({ blueprint });
  } catch (error) {
    console.error(error);
    res.status(500).json({ error: "The server could not generate the blueprint." });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => console.log(`Savage Blueprint Studio running at http://localhost:${port}`));
