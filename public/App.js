(() => {
  const state = {
    rawFile: null,
    optimizedBlob: null,
    originalUrl: null,
    processedUrl: null,
    activeSource: 'original',
    blueprint: null,
    targetDaw: 'BandLab',
    modalSections: {}
  };

  // DOM Elements
  const dropZone = document.getElementById('dropZone');
  const audioInput = document.getElementById('audioInput');
  const browseBtn = document.getElementById('browseBtn');
  const fileTitle = document.getElementById('fileTitle');
  const fileMeta = document.getElementById('fileMeta');
  const dawSelect = document.getElementById('dawSelect');
  const focusSelect = document.getElementById('focusSelect');
  const analyzeBtn = document.getElementById('analyzeBtn');

  const playerBar = document.getElementById('playerBar');
  const playPauseBtn = document.getElementById('playPauseBtn');
  const abToggleBtn = document.getElementById('abToggleBtn');
  const renderDspBtn = document.getElementById('renderDspBtn');
  const waveformCanvas = document.getElementById('waveformCanvas');
  const timeDisplay = document.getElementById('timeDisplay');

  const statusBanner = document.getElementById('statusBanner');
  const statusText = document.getElementById('statusText');
  const emptyState = document.getElementById('emptyState');
  const blueprintDeck = document.getElementById('blueprintDeck');
  const exportPdfBtn = document.getElementById('exportPdfBtn');
  const themeToggleBtn = document.getElementById('themeToggleBtn');

  const cardModal = document.getElementById('cardModal');
  const modalTitle = document.getElementById('modalTitle');
  const modalBody = document.getElementById('modalBody');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const copyModalBtn = document.getElementById('copyModalBtn');

  const audioPlayer = new Audio();
  let animFrameId = null;

  function showStatus(msg) {
    statusText.textContent = msg;
    statusBanner.classList.remove('hidden');
  }

  function hideStatus() {
    statusBanner.classList.add('hidden');
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec)) return '00:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  // Client-side Web Audio API downsampler to prevent Render payload/timeout failures
  async function compressAudioClientSide(file) {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return file;

    try {
      const arrayBuffer = await file.arrayBuffer();
      const ctx = new AudioCtx();
      const decoded = await ctx.decodeAudioData(arrayBuffer);
      await ctx.close();

      // Draw static waveform bars immediately
      drawWaveformPeaks(decoded);

      // Cap at 90s mono 22.05kHz WAV (~3.9MB max) so uploads succeed rapidly
      const targetRate = 22050;
      const maxSeconds = Math.min(decoded.duration, 90);
      const frameCount = Math.floor(maxSeconds * targetRate);
      const offlineCtx = new OfflineAudioContext(1, frameCount, targetRate);

      const source = offlineCtx.createBufferSource();
      source.buffer = decoded;
      source.connect(offlineCtx.destination);
      source.start(0);

      const rendered = await offlineCtx.startRendering();
      return encodeWavMono16(rendered);
    } catch (err) {
      console.warn('Client-side AudioContext decode fallback to raw file:', err.message);
      return file;
    }
  }

  function encodeWavMono16(audioBuffer) {
    const samples = audioBuffer.getChannelData(0);
    const buffer = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(buffer);

    const writeString = (offset, str) => {
      for (let i = 0; i < str.length; i++) {
        view.setUint8(offset + i, str.charCodeAt(i));
      }
    };

    writeString(0, 'RIFF');
    view.setUint32(4, 36 + samples.length * 2, true);
    writeString(8, 'WAVE');
    writeString(12, 'fmt ');
    view.setUint32(16, 16, true);
    view.setUint16(20, 1, true);
    view.setUint16(22, 1, true);
    view.setUint32(24, audioBuffer.sampleRate, true);
    view.setUint32(28, audioBuffer.sampleRate * 2, true);
    view.setUint16(32, 2, true);
    view.setUint16(34, 16, true);
    writeString(36, 'data');
    view.setUint32(40, samples.length * 2, true);

    let offset = 44;
    for (let i = 0; i < samples.length; i++, offset += 2) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(offset, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    return new Blob([buffer], { type: 'audio/wav' });
  }

  function drawWaveformPeaks(audioBuffer) {
    const ctx = waveformCanvas.getContext('2d');
    const width = waveformCanvas.width;
    const height = waveformCanvas.height;
    ctx.clearRect(0, 0, width, height);

    const data = audioBuffer.getChannelData(0);
    const step = Math.ceil(data.length / 120);
    const barWidth = width / 120;

    for (let i = 0; i < 120; i++) {
      let max = 0;
      for (let j = 0; j < step; j++) {
        const val = Math.abs(data[i * step + j] || 0);
        if (val > max) max = val;
      }
      const barHeight = Math.max(4, max * (height * 0.85));
      const x = i * barWidth;
      const y = (height - barHeight) / 2;

      ctx.fillStyle = i % 3 === 0 ? '#FF6B00' : '#D4AF37';
      ctx.fillRect(x + 1, y, Math.max(2, barWidth - 2), barHeight);
    }
  }

  async function handleFileSelected(file) {
    if (!file) return;
    state.rawFile = file;
    state.processedUrl = null;
    state.activeSource = 'original';
    abToggleBtn.disabled = true;
    abToggleBtn.textContent = 'Source: ORIGINAL';

    if (state.originalUrl) URL.revokeObjectURL(state.originalUrl);
    state.originalUrl = URL.createObjectURL(file);
    audioPlayer.src = state.originalUrl;

    fileTitle.textContent = file.name;
    fileMeta.textContent = `${(file.size / (1024 * 1024)).toFixed(2)} MB • Ready for Savage Code extraction`;
    playerBar.classList.remove('hidden');

    showStatus('Optimizing audio buffer in browser...');
    state.optimizedBlob = await compressAudioClientSide(file);
    hideStatus();
    analyzeBtn.disabled = false;
  }

  // Upload Events
  browseBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    audioInput.click();
  });
  dropZone.addEventListener('click', () => audioInput.click());
  audioInput.addEventListener('change', (e) => handleFileSelected(e.target.files[0]));

  dropZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropZone.classList.add('drag-over');
  });
  dropZone.addEventListener('dragleave', () => dropZone.classList.remove('drag-over'));
  dropZone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropZone.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) handleFileSelected(e.dataTransfer.files[0]);
  });

  // Audio Player Controls
  playPauseBtn.addEventListener('click', () => {
    if (audioPlayer.paused) {
      audioPlayer.play();
      playPauseBtn.innerHTML = '&#10074;&#10074;';
    } else {
      audioPlayer.pause();
      playPauseBtn.innerHTML = '&#9654;';
    }
  });

  audioPlayer.addEventListener('timeupdate', () => {
    timeDisplay.textContent = `${formatTime(audioPlayer.currentTime)} / ${formatTime(audioPlayer.duration)}`;
  });

  audioPlayer.addEventListener('ended', () => {
    playPauseBtn.innerHTML = '&#9654;';
  });

  abToggleBtn.addEventListener('click', () => {
    if (!state.processedUrl) return;
    const wasPlaying = !audioPlayer.paused;
    const currentTime = audioPlayer.currentTime;

    if (state.activeSource === 'original') {
      state.activeSource = 'processed';
      audioPlayer.src = state.processedUrl;
      abToggleBtn.textContent = 'Source: PROCESSED WAV';
    } else {
      state.activeSource = 'original';
      audioPlayer.src = state.originalUrl;
      abToggleBtn.textContent = 'Source: ORIGINAL';
    }

    audioPlayer.currentTime = currentTime;
    if (wasPlaying) audioPlayer.play();
  });

  // Run AI Blueprint Analysis
  analyzeBtn.addEventListener('click', async () => {
    if (!state.optimizedBlob) return;
    analyzeBtn.disabled = true;
    state.targetDaw = dawSelect.value;

    showStatus(`Decoding sonic DNA & mapping ${state.targetDaw} patches via Gemini 4 Hydrogen...`);

    try {
      const formData = new FormData();
      formData.append('audio', state.optimizedBlob, state.rawFile.name || 'track.wav');
      formData.append('daw', state.targetDaw);
      formData.append('focusMode', focusSelect.value);

      const res = await fetch('/api/analyze', {
        method: 'POST',
        body: formData
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Analysis failed');
      }

      state.blueprint = data.blueprint;
      renderBlueprint(data.blueprint, data.targetDaw);
      hideStatus();
    } catch (err) {
      showStatus(`Error: ${err.message}`);
    } finally {
      analyzeBtn.disabled = false;
    }
  });

  // Render Real FFmpeg DSP Preview
  renderDspBtn.addEventListener('click', async () => {
    if (!state.optimizedBlob || !state.blueprint) return;
    renderDspBtn.disabled = true;
    showStatus('Rendering 48kHz 16-bit stereo WAV vocal/mix preview via FFmpeg DSP...');

    try {
      const formData = new FormData();
      formData.append('audio', state.optimizedBlob, state.rawFile.name || 'track.wav');
      formData.append('dspParams', JSON.stringify(state.blueprint.masteringAndTranslation.dspValues || {}));

      const res = await fetch('/api/process-preview', {
        method: 'POST',
        body: formData
      });

      if (!res.ok) {
        const errJson = await res.json();
        throw new Error(errJson.error || 'DSP render failed');
      }

      const wavBlob = await res.blob();
      if (state.processedUrl) URL.revokeObjectURL(state.processedUrl);
      state.processedUrl = URL.createObjectURL(wavBlob);

      abToggleBtn.disabled = false;
      state.activeSource = 'processed';
      audioPlayer.src = state.processedUrl;
      abToggleBtn.textContent = 'Source: PROCESSED WAV';
      audioPlayer.play();
      playPauseBtn.innerHTML = '&#10074;&#10074;';
      hideStatus();
    } catch (err) {
      showStatus(`DSP Error: ${err.message}`);
    } finally {
      renderDspBtn.disabled = false;
    }
  });

  function renderBlueprint(bp, daw) {
    emptyState.classList.add('hidden');
    blueprintDeck.classList.remove('hidden');
    exportPdfBtn.classList.remove('hidden');
    renderDspBtn.classList.remove('hidden');

    document.getElementById('badgeGenre').textContent = bp.trackIdentity.genreVibe.toUpperCase();
    document.getElementById('resTitle').textContent = bp.trackIdentity.titleGuess;
    document.getElementById('resSummary').textContent = bp.trackIdentity.sonicSummary;
    document.getElementById('resBpm').textContent = `${bp.trackIdentity.bpm} BPM`;
    document.getElementById('resKey').textContent = bp.trackIdentity.musicalKey;
    document.getElementById('resMeter').textContent = bp.trackIdentity.timeSignature;
    document.getElementById('resLufs').textContent = bp.masteringAndTranslation.targetLufs;
    document.getElementById('instCardHeading').textContent = `${daw} Instrumentation & Patches`;

    // Card 1 Preview: MIDI & Chords
    document.getElementById('previewMidi').innerHTML = `
      <div class="patch-row"><strong>Progression:</strong> ${bp.midiAndChords.chordProgression.join(' &rarr; ')}</div>
      <div class="patch-row"><strong>Bassline:</strong> ${bp.midiAndChords.basslineNotes}</div>
      <div class="patch-row"><strong>Groove:</strong> ${bp.midiAndChords.drumGroovePattern}</div>
    `;

    // Card 2 Preview: Instruments
    document.getElementById('previewInstruments').innerHTML = bp.instrumentationPatches
      .slice(0, 3)
      .map(
        (inst) => `
        <div class="patch-row">
          <strong>${inst.role}:</strong> ${inst.dawPresetMatch} (${inst.instrumentName})
        </div>`
      )
      .join('');

    // Card 3 Preview: Lead Vocal Chain
    document.getElementById('previewLeadVocal').innerHTML = bp.leadVocalChain
      .slice(0, 3)
      .map(
        (step) => `
        <div class="patch-row">
          <strong>${step.stepOrder}. ${step.dawStockPlugin}:</strong> ${step.exactSettings}
        </div>`
      )
      .join('');

    // Card 4 Preview: Harmonies & Mastering
    document.getElementById('previewHarmonies').innerHTML = `
      <div class="patch-row"><strong>Ceiling:</strong> ${bp.masteringAndTranslation.truePeakCeiling} &bull; ${bp.masteringAndTranslation.targetLufs}</div>
      <div class="patch-row"><strong>Humanization:</strong> ${bp.masteringAndTranslation.humanizationTip}</div>
    `;

    // Populate Full Pop-Out Modal Sections
    state.modalSections = {
      modalMidi: {
        title: `01 • MIDI, Chords & Groove Map (${bp.trackIdentity.musicalKey} @ ${bp.trackIdentity.bpm} BPM)`,
        html: `
          <div class="detail-block"><h4>Chord Progression</h4><p class="detail-meta">${bp.midiAndChords.chordProgression.join('  |  ')}</p></div>
          <div class="detail-block"><h4>808 / Bassline MIDI Pattern</h4><p>${bp.midiAndChords.basslineNotes}</p></div>
          <div class="detail-block"><h4>Lead Synth / Hook Melody Notes</h4><p>${bp.midiAndChords.melodyHookNotes}</p></div>
          <div class="detail-block"><h4>Drum Bounce &amp; Percussion Pocket</h4><p>${bp.midiAndChords.drumGroovePattern}</p></div>
        `
      },
      modalInstruments: {
        title: `02 • ${daw} Instrumentation & Sound Design Patches`,
        html: bp.instrumentationPatches
          .map(
            (inst) => `
            <div class="detail-block">
              <h4>${inst.role} — ${inst.instrumentName}</h4>
              <p class="detail-meta">Patch Match: ${inst.dawPresetMatch}</p>
              <p><strong>Sound Design:</strong> ${inst.synthOrSoundDesign}</p>
              <p><strong>Mix &amp; EQ:</strong> ${inst.eqAndMixNotes}</p>
            </div>`
          )
          .join('')
      },
      modalLeadVocal: {
        title: `03 • ${daw} Lead Vocal Signal Chain`,
        html: bp.leadVocalChain
          .map(
            (step) => `
            <div class="detail-block">
              <h4>Step ${step.stepOrder}: ${step.effectType} (${step.dawStockPlugin})</h4>
              <p class="detail-meta">${step.exactSettings}</p>
              <p>${step.engineeringPurpose}</p>
            </div>`
          )
          .join('')
      },
      modalHarmonies: {
        title: `04 • Harmonies, Stereo Width & Release Mastering`,
        html: `
          ${bp.harmonyAndAdlibChain
            .map(
              (layer) => `
              <div class="detail-block">
                <h4>${layer.layerName} (${layer.panningAndWidth})</h4>
                <p class="detail-meta">${layer.dawStockPlugin}: ${layer.exactSettings}</p>
              </div>`
            )
            .join('')}
          <div class="detail-block">
            <h4>Master Bus &amp; Organic Humanization</h4>
            <p class="detail-meta">Target: ${bp.masteringAndTranslation.targetLufs} | True Peak: ${bp.masteringAndTranslation.truePeakCeiling}</p>
            <p><strong>Stereo Width:</strong> ${bp.masteringAndTranslation.stereoWidthTip}</p>
            <p><strong>Human Feel:</strong> ${bp.masteringAndTranslation.humanizationTip}</p>
          </div>
        `
      }
    };
  }

  // Pop-Out Card Modal Handlers
  document.querySelectorAll('.blueprint-card').forEach((card) => {
    card.addEventListener('click', () => {
      const key = card.getAttribute('data-modal');
      const section = state.modalSections[key];
      if (!section) return;
      modalTitle.textContent = section.title;
      modalBody.innerHTML = section.html;
      cardModal.classList.remove('hidden');
    });
  });

  closeModalBtn.addEventListener('click', () => cardModal.classList.add('hidden'));
  cardModal.addEventListener('click', (e) => {
    if (e.target === cardModal) cardModal.classList.add('hidden');
  });

  copyModalBtn.addEventListener('click', async () => {
    const text = `${modalTitle.textContent}\n\n${modalBody.innerText}`;
    await navigator.clipboard.writeText(text);
    copyModalBtn.textContent = 'Copied!';
    setTimeout(() => (copyModalBtn.textContent = 'Copy Patch Notes'), 1500);
  });

  // PDF Export
  exportPdfBtn.addEventListener('click', () => window.print());

  // Theme Toggle (Marble Gold <-> Obsidian Studio)
  themeToggleBtn.addEventListener('click', () => {
    const isMarble = document.body.classList.contains('theme-marble-gold');
    if (isMarble) {
      document.body.classList.remove('theme-marble-gold');
      document.body.classList.add('theme-obsidian');
      themeToggleBtn.innerHTML = '<span class="dot-gold"></span> Obsidian Studio';
    } else {
      document.body.classList.remove('theme-obsidian');
      document.body.classList.add('theme-marble-gold');
      themeToggleBtn.innerHTML = '<span class="dot-gold"></span> Marble Gold';
    }
  });
})();
