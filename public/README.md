# Savage Code Blueprint Studio

## What this includes
- A completely black upload screen before a user selects a track.
- After upload, the studio interface appears.
- Audio preview, waveform display, clip start/end controls and a 15-second maximum.
- A "Find loudest 15s" helper.
- DAW selection: BandLab, FL Studio, Logic Pro, Ableton Live and GarageBand.
- A backend endpoint that sends only the selected 15-second WAV clip to Gemini and renders returned Studio Patch Cards.

## Run locally
1. Install Node.js 18 or newer.
2. Open a terminal in this folder.
3. Run `npm install`.
4. Copy `.env.example` to `.env`.
5. Put your Gemini API key in `.env` as `GEMINI_API_KEY=...`.
6. Run `npm start`.
7. Open `http://localhost:3000`.

## Important
- Do not put your Gemini API key in `app.js`, HTML, or any browser code.
- This is a working starter project, not a hosted website. Deploy the whole project to a Node-capable host that supports environment variables and server routes.
- The browser decodes the source track locally and sends only the selected clip to the server when the user clicks Generate.
- Audio analysis values shown before generation are simple local peak/RMS estimates. BPM and key are AI estimates and may be uncertain.
- The UI is responsive and designed for desktop, tablet and mobile.
