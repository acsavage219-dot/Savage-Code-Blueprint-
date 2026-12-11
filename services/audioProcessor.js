const { execFile } = require('child_process');
const ffmpegPath = require('ffmpeg-static');

function clamp(val, min, max, fallback) {
  const num = Number(val);
  if (Number.isNaN(num)) return fallback;
  return Math.min(max, Math.max(min, num));
}

function runFfmpeg(args) {
  return new Promise((resolve, reject) => {
    execFile(ffmpegPath, args, { maxBuffer: 1024 * 1024 * 15 }, (error, stdout, stderr) => {
      if (error) {
        console.error('FFmpeg Command:', ffmpegPath, args.join(' '));
        console.error('FFmpeg stderr:', stderr);
        return reject(new Error(`Audio processing error: ${error.message}`));
      }
      resolve({ stdout, stderr });
    });
  });
}

// Extracts audio from MP3, M4A, MP4, WAV, etc. into mono 24kHz MP3 for Gemini
async function normalizeAudioForAI(inputPath, outputPath) {
  const args = [
    '-y',
    '-i', inputPath,
    '-vn',
    '-t', '90',
    '-ac', '1',
    '-ar', '24000',
    '-b:a', '64k',
    outputPath
  ];
  await runFfmpeg(args);
}

// Builds clamped FFmpeg filtergraph and exports 48kHz 16-bit stereo WAV from MP3/M4A/MP4/WAV
async function renderVocalPreview(inputPath, outputPath, rawParams = {}) {
  const hpHz = clamp(rawParams.highpassHz, 20, 20000, 85);
  const deessHz = clamp(rawParams.deessHz, 4000, 6000, 5200);
  const compThresh = clamp(rawParams.compThresholdDb, -40, -6, -18);
  const compRatio = clamp(rawParams.compRatio, 1.5, 10, 3.2);
  const airGain = clamp(rawParams.airShelfGainDb, -6, 8, 2.5);
  const wetMix = clamp(rawParams.wetMix, 0.05, 0.35, 0.14);
  const dryMix = Number((1 - wetMix).toFixed(2));

  const filterGraph = [
    'aresample=48000',
    'aformat=sample_fmts=fltp:channel_layouts=stereo',
    `highpass=f=${hpHz}:p=2`,
    `equalizer=f=260:t=q:w=1.4:g=-2.0`,
    `equalizer=f=3200:t=q:w=1.2:g=1.8`,
    `treble=g=${airGain}:f=10500`,
    `deesser=i=0.45:m=0.5:f=${deessHz}:s=o`,
    `acompressor=threshold=${compThresh}dB:ratio=${compRatio}:attack=10:release=110:makeup=2.5dB`,
    `asplit=2[dry][wet]`,
    `[wet]aecho=0.8:0.75:45|90:0.22|0.12[rev]`,
    `[dry][rev]amix=inputs=2:weights=${dryMix} ${wetMix}:normalize=0`,
    `alimiter=limit=0.95`
  ].join(',');

  const args = [
    '-y',
    '-i', inputPath,
    '-vn',
    '-t', '60',
    '-af', filterGraph,
    '-ar', '48000',
    '-ac', '2',
    '-c:a', 'pcm_s16le',
    outputPath
  ];

  await runFfmpeg(args);
}

module.exports = {
  normalizeAudioForAI,
  renderVocalPreview
};
