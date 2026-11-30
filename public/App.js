const $ = (id) => document.getElementById(id);
const fileInput = $("audioFile");
const gate = $("uploadGate");
const studio = $("studio");
const player = $("audioPlayer");
let audioFile = null, audioUrl = null, audioBuffer = null, selectedDaw = "BandLab";
let duration = 0, start = 0, end = 15, audioContext = null, waveformData = null;

function fmtTime(seconds) {
  const s = Math.max(0, Math.floor(seconds || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
function setStatus(message, type="loading") {
  const el = $("status");
  el.textContent = message;
  el.className = `status show ${type}`;
}
function clearStatus() { $("status").className = "status"; }

fileInput.addEventListener("change", async (event) => {
  const file = event.target.files?.[0];
  if (!file) return;
  const allowed = /audio\/|\.mp3$|\.wav$|\.m4a$|\.aac$/i.test(file.type + " " + file.name);
  if (!allowed) { $("gateError").textContent = "Please choose an MP3, WAV, M4A or AAC audio file."; return; }
  if (file.size > 50 * 1024 * 1024) { $("gateError").textContent = "This file is over the 50 MB upload limit."; return; }
  try {
    audioFile = file;
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    audioUrl = URL.createObjectURL(file);
    player.src = audioUrl;
    $("fileName").textContent = file.name;
    $("fileInfo").textContent = `${(file.size / 1024 / 1024).toFixed(1)} MB Â· ${file.type || "audio file"}`;
    gate.classList.add("is-hidden");
    studio.classList.remove("is-hidden");
    clearStatus();
    $("resultsSection").classList.add("is-hidden");
    setStatus("Loading your audio waveformâ¦", "loading");
    await decodeTrack(file);
  } catch (err) {
    setStatus("This browser could not read that audio file. Try converting it to WAV or MP3.", "error");
  }
});

async function decodeTrack(file) {
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  audioContext = audioContext || new AudioCtx();
  const bytes = await file.arrayBuffer();
  audioBuffer = await audioContext.decodeAudioData(bytes.slice(0));
  duration = audioBuffer.duration;
  start = 0;
  end = Math.min(15, duration);
  $("trackLength").textContent = fmtTime(duration);
  $("waveEnd").textContent = fmtTime(duration);
  $("durationReadout").textContent = `${duration.toFixed(1)} s`;
  $("startRange").max = Math.max(0, duration - 0.1);
  $("endRange").max = duration;
  $("startRange").value = 0;
  $("endRange").value = end;
  $("startRange").step = $("endRange").step = ".1";
  $("startRange").disabled = duration <= 15;
  $("endRange").disabled = duration <= 15;
  calculateLevels();
  drawWaveform();
  updateClipUI();
  setStatus("Track loaded. Select a section and your DAW, then generate your blueprint.", "success");
}
function calculateLevels() {
  let peak = 0, sum = 0, count = 0;
  for (let c = 0; c < audioBuffer.numberOfChannels; c++) {
    const data = audioBuffer.getChannelData(c);
    const stride = Math.max(1, Math.floor(data.length / 120000));
    for (let i = 0; i < data.length; i += stride) {
      const v = Math.abs(data[i]); peak = Math.max(peak, v); sum += v * v; count++;
    }
  }
  const db = v => v > 0 ? `${(20 * Math.log10(v)).toFixed(1)} dB` : "ââ dB";
  $("peakLevel").textContent = db(peak);
  $("avgLevel").textContent = db(Math.sqrt(sum / Math.max(1, count)));
}
function drawWaveform() {
  const canvas = $("waveform"), rect = canvas.getBoundingClientRect(), dpr = window.devicePixelRatio || 1;
  canvas.width = Math.max(1, Math.floor(rect.width * dpr));
  canvas.height = Math.max(1, Math.floor(rect.height * dpr));
  const ctx = canvas.getContext("2d");
  ctx.scale(dpr, dpr);
  const w = rect.width, h = rect.height;
  ctx.clearRect(0, 0, w, h);
  ctx.strokeStyle = "#28231d"; ctx.lineWidth = 1;
  ctx.beginPath(); ctx.moveTo(0, h/2); ctx.lineTo(w, h/2); ctx.stroke();
  const data = audioBuffer.getChannelData(0), samples = Math.floor(w);
  const step = Math.max(1, Math.floor(data.length / samples));
  ctx.strokeStyle = "#d49a50"; ctx.lineWidth = 1;
  for (let x = 0; x < samples; x++) {
    let min = 1, max = -1;
    const from = x * step, to = Math.min(data.length, from + step);
    for (let j = from; j < to; j += 1) { min = Math.min(min, data[j]); max = Math.max(max, data[j]); }
    ctx.beginPath(); ctx.moveTo(x, (1 + min) * h / 2); ctx.lineTo(x, (1 + max) * h / 2); ctx.stroke();
  }
}
function updateClipUI() {
  const clip = end - start;
  $("startReadout").textContent = `${start.toFixed(1)} s`;
  $("endReadout").textContent = `${end.toFixed(1)} s`;
  $("clipLength").textContent = `${clip.toFixed(1)} s`;
  $("startOutput").textContent = `${start.toFixed(1)} s`;
  $("endOutput").textContent = `${end.toFixed(1)} s`;
  const selection = $("selection");
  selection.style.left = `${duration ? start / duration * 100 : 0}%`;
  selection.style.width = `${duration ? clip / duration * 100 : 0}%`;
}
$("startRange").addEventListener("input", () => {
  start = Math.min(Number($("startRange").value), Math.max(0, duration - 0.5));
  if (end - start > 15) end = start + 15;
  if (end > duration) { end = duration; start = Math.max(0, end - 15); }
  $("startRange").value = start; $("endRange").value = end; updateClipUI();
});
$("endRange").addEventListener("input", () => {
  end = Number($("endRange").value);
  if (end - start > 15) start = end - 15;
  if (end - start < 0.5) end = Math.min(duration, start + 0.5);
  $("startRange").value = start; $("endRange").value = end; updateClipUI();
});
$("playClip").addEventListener("click", () => {
  if (!audioBuffer) return;
  player.currentTime = start;
  player.play();
  const stopAt = end;
  const stop = () => { if (player.currentTime >= stopAt) { player.pause(); player.removeEventListener("timeupdate", stop); } };
  player.addEventListener("timeupdate", stop);
});
$("loudestClip").addEventListener("click", () => {
  if (!audioBuffer) return;
  const data = audioBuffer.getChannelData(0), sr = audioBuffer.sampleRate;
  const win = Math.min(15, duration), size = Math.floor(win * sr), hop = Math.max(1, Math.floor(sr));
  let bestStart = 0, bestEnergy = -1;
  for (let p = 0; p + size <= data.length; p += hop) {
    let e = 0;
    for (let i = p; i < p + size; i += 8) e += data[i] * data[i];
    if (e > bestEnergy) { bestEnergy = e; bestStart = p / sr; }
  }
  start = bestStart; end = Math.min(duration, start + win);
  $("startRange").value = start; $("endRange").value = end; updateClipUI();
});
document.querySelectorAll(".daw").forEach(button => button.addEventListener("click", () => {
  document.querySelectorAll(".daw").forEach(b => b.classList.remove("selected"));
  button.classList.add("selected");
  selectedDaw = button.dataset.daw;
  $("chosenDaw").textContent = selectedDaw;
}));

// Encode only the selected audio range as a compact, mono PCM WAV file.
function encodeWav(buffer, from, to) {
  const sampleRate = Math.min(buffer.sampleRate, 24000);
  const source = buffer.getChannelData(0);
  const startIndex = Math.floor(from * buffer.sampleRate);
  const endIndex = Math.min(source.length, Math.floor(to * buffer.sampleRate));
  const ratio = buffer.sampleRate / sampleRate;
  const length = Math.max(1, Math.floor((endIndex - startIndex) / ratio));
  const bytes = new ArrayBuffer(44 + length * 2), view = new DataView(bytes);
  const write = (offset, str) => { for (let i=0;i<str.length;i++) view.setUint8(offset+i,str.charCodeAt(i)); };
  write(0,"RIFF"); view.setUint32(4,36+length*2,true); write(8,"WAVE"); write(12,"fmt ");
  view.setUint32(16,16,true); view.setUint16(20,1,true); view.setUint16(22,1,true);
  view.setUint32(24,sampleRate,true); view.setUint32(28,sampleRate*2,true);
  view.setUint16(32,2,true); view.setUint16(34,16,true); write(36,"data"); view.setUint32(40,length*2,true);
  for(let i=0;i<length;i++){
    const sample = source[Math.min(endIndex-1, startIndex + Math.floor(i*ratio))] || 0;
    const s = Math.max(-1,Math.min(1,sample));
    view.setInt16(44+i*2,s<0?s*0x8000:s*0x7fff,true);
  }
  return new Blob([bytes],{type:"audio/wav"});
}
$("generateButton").addEventListener("click", async () => {
  if (!audioBuffer || !audioFile) return;
  if (end - start > 15.01 || end <= start) { setStatus("Choose a valid clip no longer than 15 seconds.", "error"); return; }
  const button = $("generateButton");
  button.disabled = true; button.textContent = "Analyzing selected clipâ¦";
  setStatus("Preparing your selected clip and requesting the blueprintâ¦", "loading");
  try {
    const wav = encodeWav(audioBuffer, start, end);
    const form = new FormData();
    form.append("audio", wav, "selected-clip.wav");
    form.append("daw", selectedDaw);
    form.append("clipStart", String(start));
    form.append("clipEnd", String(end));
    const response = await fetch("/api/blueprint", {method:"POST", body:form});
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `Server error (${response.status}).`);
    renderBlueprint(data.blueprint || data);
    $("resultsSection").classList.remove("is-hidden");
    setStatus("Your Studio Patch Cards are ready.", "success");
    $("resultsSection").scrollIntoView({behavior:"smooth"});
  } catch (err) {
    setStatus(`${err.message} Make sure the website server is running and its AI API key is configured.`, "error");
  } finally {
    button.disabled = false; button.textContent = "â§ Generate Savage Code Blueprint";
  }
});
function renderBlueprint(data) {
  const results = $("results");
  results.innerHTML = "";
  const cards = Array.isArray(data.cards) ? data.cards : [
    {title:"Track overview",summary:data.overview || "No overview was returned."},
    {title:"Mix direction",summary:data.mix_direction || "No mix direction was returned."},
    {title:"Patch cards",steps:data.steps || []}
  ];
  cards.forEach(card => {
    const article = document.createElement("article"); article.className = "patch-card";
    const title = document.createElement("h3"); title.textContent = card.title || "Studio Patch Card"; article.append(title);
    if (card.category) { const tag=document.createElement("span");tag.className="tag";tag.textContent=card.category;article.append(tag); }
    if (card.summary) { const p=document.createElement("p");p.textContent=card.summary;article.append(p); }
    if (card.instrument) { const p=document.createElement("p");p.innerHTML="";p.textContent=`Instrument: ${card.instrument}`;article.append(p); }
    if (card.stock_tool) { const p=document.createElement("p");p.textContent=`Stock tool: ${card.stock_tool}`;article.append(p); }
    const steps = card.steps || card.instructions || [];
    if (steps.length) {
      const list=document.createElement("ol");
      steps.forEach(step=>{const li=document.createElement("li");li.textContent=typeof step==="string"?step:JSON.stringify(step);list.append(li);});
      article.append(list);
    }
    if (card.settings && typeof card.settings==="object") {
      const p=document.createElement("p");
      p.textContent=Object.entries(card.settings).map(([k,v])=>`${k}: ${v}`).join(" Â· ");
      article.append(p);
    }
    results.append(article);
  });
  if (!cards.length) results.textContent = "The AI returned no patch cards.";
}
$("copyButton").addEventListener("click", async () => {
  const text = $("results").innerText;
  try { await navigator.clipboard.writeText(text); $("copyButton").textContent="Copied"; }
  catch { $("copyButton").textContent="Select and copy the cards"; }
});
window.addEventListener("resize", () => { if(audioBuffer) drawWaveform(); });
