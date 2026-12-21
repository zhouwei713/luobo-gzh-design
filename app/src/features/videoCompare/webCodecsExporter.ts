import { ArrayBufferTarget, Muxer } from 'mp4-muxer';
import { calculateVideoGrid } from './layout';
import { drawOverlayLabels } from './compositor';
import type { BrowserVideoExportRequest, VideoExportProgress, VideoExportResult } from './types';

const VIDEO_CODEC_CANDIDATES = [
  'avc1.640028', // High Profile L4.0 (up to 1080p30)
  'avc1.4d0028', // Main Profile L4.0
  'avc1.420028', // Baseline Profile L4.0
  'avc1.640032', // High Profile L5.0 (high res fallback)
];

const throwIfAborted = (signal: AbortSignal) => {
  if (signal.aborted) throw new DOMException('导出已取消', 'AbortError');
};

async function findSupportedVideoConfig(
  width: number,
  height: number,
  fps: number,
): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return null;

  const pixels = width * height;
  const bitrate = pixels >= 1920 * 1080 ? 6_000_000 : 3_500_000;

  for (const hardwareAcceleration of ['prefer-hardware', 'no-preference'] as const) {
    for (const codec of VIDEO_CODEC_CANDIDATES) {
      const candidate: VideoEncoderConfig = {
        codec,
        width,
        height,
        bitrate,
        framerate: fps,
        hardwareAcceleration,
        avc: { format: 'avc' },
      };
      try {
        const support = await VideoEncoder.isConfigSupported(candidate);
        if (support.supported) return support.config ?? candidate;
      } catch {
        // Try next codec candidate
      }
    }
  }
  return null;
}

async function findSupportedAudioConfig(
  numberOfChannels: number,
  sampleRate: number,
): Promise<AudioEncoderConfig | null> {
  if (typeof AudioEncoder === 'undefined' || typeof AudioData === 'undefined') return null;
  const candidate: AudioEncoderConfig = {
    codec: 'mp4a.40.2',
    numberOfChannels,
    sampleRate,
    bitrate: 160_000,
  };
  try {
    const support = await AudioEncoder.isConfigSupported(candidate);
    if (support.supported) return support.config ?? candidate;
  } catch {
    return null;
  }
  return null;
}

function loadVideoElement(file: File, signal: AbortSignal): Promise<{ video: HTMLVideoElement; url: string }> {
  return new Promise((resolve, reject) => {
    throwIfAborted(signal);
    const url = URL.createObjectURL(file);
    const video = document.createElement('video');
    video.muted = true;
    video.playsInline = true;
    video.preload = 'auto';
    video.crossOrigin = 'anonymous';
    video.src = url;

    const cleanup = () => {
      video.removeEventListener('loadeddata', onLoaded);
      video.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
    };

    const onLoaded = () => {
      cleanup();
      resolve({ video, url });
    };

    const onError = () => {
      cleanup();
      URL.revokeObjectURL(url);
      reject(new Error(`无法解码视频素材：${file.name}`));
    };

    const onAbort = () => {
      cleanup();
      video.removeAttribute('src');
      video.load();
      URL.revokeObjectURL(url);
      reject(new DOMException('导出已取消', 'AbortError'));
    };

    video.addEventListener('loadeddata', onLoaded, { once: true });
    video.addEventListener('error', onError, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
    video.load();
  });
}

function seekVideo(video: HTMLVideoElement, targetSeconds: number, signal: AbortSignal): Promise<void> {
  const maxTime = Number.isFinite(video.duration) && video.duration > 0 ? Math.max(0, video.duration - 0.002) : targetSeconds;
  const clamped = Math.max(0, Math.min(maxTime, targetSeconds));
  if (Math.abs(video.currentTime - clamped) < 0.003 && video.readyState >= 2) {
    return Promise.resolve();
  }

  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('导出已取消', 'AbortError'));
      return;
    }

    let settled = false;
    const finish = (err?: unknown) => {
      if (settled) return;
      settled = true;
      window.clearTimeout(timer);
      video.removeEventListener('seeked', onSeeked);
      video.removeEventListener('error', onError);
      signal.removeEventListener('abort', onAbort);
      if (err) reject(err);
      else resolve();
    };

    const onSeeked = () => finish();
    const onError = () => finish(new Error('视频帧定位失败'));
    const onAbort = () => finish(new DOMException('导出已取消', 'AbortError'));
    // Guard against browsers occasionally not firing seeked for near-identical timestamps.
    const timer = window.setTimeout(() => finish(), 4000);

    video.addEventListener('seeked', onSeeked, { once: true });
    video.addEventListener('error', onError, { once: true });
    signal.addEventListener('abort', onAbort, { once: true });
    video.currentTime = clamped;
  });
}

async function decodeSelectedAudio(
  file: File,
  offsetSeconds: number,
  isPrimaryTrack: boolean,
  durationSeconds: number,
  signal: AbortSignal,
): Promise<{ channels: Float32Array[]; sampleRate: number; numberOfChannels: number; totalFrames: number } | null> {
  const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const buffer = await file.arrayBuffer();
  throwIfAborted(signal);

  const ctx = new AudioCtx();
  let decoded: AudioBuffer;
  try {
    decoded = await ctx.decodeAudioData(buffer.slice(0));
  } catch {
    return null;
  } finally {
    void ctx.close().catch(() => undefined);
  }

  const sampleRate = decoded.sampleRate;
  const numberOfChannels = Math.min(2, decoded.numberOfChannels);
  const totalFrames = Math.max(1, Math.floor(durationSeconds * sampleRate));
  const audioStart = isPrimaryTrack ? 0 : Math.max(0, offsetSeconds);
  const audioDelay = isPrimaryTrack ? 0 : Math.max(0, -offsetSeconds);
  const startSample = Math.floor(audioStart * sampleRate);
  const delaySamples = Math.floor(audioDelay * sampleRate);

  const channels: Float32Array[] = [];
  for (let ch = 0; ch < numberOfChannels; ch += 1) {
    const src = decoded.getChannelData(ch);
    const out = new Float32Array(totalFrames);
    const copyLen = Math.max(0, Math.min(totalFrames - delaySamples, src.length - startSample));
    if (copyLen > 0) {
      out.set(src.subarray(startSample, startSample + copyLen), delaySamples);
    }
    channels.push(out);
  }

  return { channels, sampleRate, numberOfChannels, totalFrames };
}

/**
 * Hardware-accelerated browser MP4 export using WebCodecs + mp4-muxer.
 * Returns `null` when the browser lacks required WebCodecs support so the caller
 * can transparently fall back to FFmpeg WASM.
 */
export async function tryExportVideoWithWebCodecs(
  request: BrowserVideoExportRequest,
  onProgress: (progress: VideoExportProgress) => void,
  signal: AbortSignal,
): Promise<VideoExportResult | null> {
  const { config, inputs, durationSeconds } = request;
  const videoConfig = await findSupportedVideoConfig(config.width, config.height, config.fps);
  if (!videoConfig) return null;

  const wantAudio = config.audioMode === 'selected-track';
  let audioDataPrepared: Awaited<ReturnType<typeof decodeSelectedAudio>> = null;
  let audioConfig: AudioEncoderConfig | null = null;

  if (wantAudio) {
    const audioInputIndex = config.tracks.findIndex((track) => track.id === config.audioTrackId);
    const audioInput = inputs[audioInputIndex];
    if (audioInputIndex < 0 || !audioInput) {
      throw new Error('选择的导出音轨已经失效，请重新选择');
    }
    onProgress({ stage: 'preparing', percent: 6, message: '正在解码选中音轨' });
    audioDataPrepared = await decodeSelectedAudio(
      audioInput.file,
      config.offsetSeconds,
      audioInputIndex === 0,
      durationSeconds,
      signal,
    );
    if (!audioDataPrepared) {
      // Fall back to FFmpeg WASM which handles a wider range of audio codecs
      // and can also accurately diagnose missing audio tracks.
      return null;
    }
    audioConfig = await findSupportedAudioConfig(audioDataPrepared.numberOfChannels, audioDataPrepared.sampleRate);
    if (!audioConfig) {
      // Browser cannot hardware-encode AAC; let FFmpeg WASM handle audio export.
      return null;
    }
  }

  throwIfAborted(signal);
  onProgress({ stage: 'loading', percent: 10, message: '已启用 GPU 硬件编码器，正在载入视频' });

  const loadedVideos: Array<{ video: HTMLVideoElement; url: string }> = [];
  let videoEncoder: VideoEncoder | null = null;
  let audioEncoder: AudioEncoder | null = null;

  try {
    for (let index = 0; index < inputs.length; index += 1) {
      const input = inputs[index];
      if (!input) continue;
      throwIfAborted(signal);
      const loaded = await loadVideoElement(input.file, signal);
      loadedVideos.push(loaded);
      onProgress({
        stage: 'preparing',
        percent: 10 + Math.round(((index + 1) / inputs.length) * 10),
        message: `正在准备第 ${index + 1} 路视频`,
      });
    }

    const target = new ArrayBufferTarget();
    const muxer = new Muxer({
      target,
      video: {
        codec: 'avc',
        width: config.width,
        height: config.height,
      },
      ...(audioConfig && audioDataPrepared
        ? {
            audio: {
              codec: 'aac',
              numberOfChannels: audioDataPrepared.numberOfChannels,
              sampleRate: audioDataPrepared.sampleRate,
            },
          }
        : {}),
      fastStart: 'in-memory',
    });

    let encoderFailure: Error | null = null;

    videoEncoder = new VideoEncoder({
      output: (chunk, meta) => muxer.addVideoChunk(chunk, meta),
      error: (err) => {
        encoderFailure = err instanceof Error ? err : new Error(String(err));
      },
    });
    videoEncoder.configure(videoConfig);

    if (audioConfig && audioDataPrepared) {
      audioEncoder = new AudioEncoder({
        output: (chunk, meta) => muxer.addAudioChunk(chunk, meta),
        error: (err) => {
          encoderFailure = err instanceof Error ? err : new Error(String(err));
        },
      });
      audioEncoder.configure(audioConfig);
    }

    // Prepare compositing canvas + pre-rendered static label overlay canvas
    const canvas = document.createElement('canvas');
    canvas.width = config.width;
    canvas.height = config.height;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) throw new Error('浏览器无法创建视频合成画布');

    const overlayCanvas = document.createElement('canvas');
    overlayCanvas.width = config.width;
    overlayCanvas.height = config.height;
    const overlayCtx = overlayCanvas.getContext('2d');
    if (overlayCtx) drawOverlayLabels(overlayCtx, config);

    const grid = calculateVideoGrid(config.tracks.length, config.layout, config.width, config.height);
    const totalFrames = Math.max(1, Math.round(durationSeconds * config.fps));
    const frameDurationUs = Math.round(1_000_000 / config.fps);
    const keyFrameInterval = Math.max(1, Math.round(config.fps * 2));

    onProgress({ stage: 'encoding', percent: 22, message: `GPU 硬件加速合成 ${config.tracks.length} 路画面` });

    for (let frameIndex = 0; frameIndex < totalFrames; frameIndex += 1) {
      throwIfAborted(signal);
      if (encoderFailure) throw encoderFailure;

      const t = frameIndex / config.fps;

      // Seek all video tracks in parallel
      await Promise.all(
        loadedVideos.map(({ video }, trackIndex) => {
          const trackTime = trackIndex === 0 ? t : Math.max(0, t + config.offsetSeconds);
          return seekVideo(video, trackTime, signal);
        }),
      );

      // Composite frame
      ctx.fillStyle = '#050908';
      ctx.fillRect(0, 0, config.width, config.height);

      for (let trackIndex = 0; trackIndex < loadedVideos.length; trackIndex += 1) {
        const cell = grid.cells[trackIndex];
        const entry = loadedVideos[trackIndex];
        if (!cell || !entry) continue;

        ctx.fillStyle = '#0b100f';
        ctx.fillRect(cell.x, cell.y, cell.width, cell.height);

        const vw = entry.video.videoWidth || cell.width;
        const vh = entry.video.videoHeight || cell.height;
        const scale = Math.min(cell.width / vw, cell.height / vh);
        const drawW = vw * scale;
        const drawH = vh * scale;
        const drawX = cell.x + (cell.width - drawW) / 2;
        const drawY = cell.y + (cell.height - drawH) / 2;

        ctx.drawImage(entry.video, drawX, drawY, drawW, drawH);
      }

      ctx.drawImage(overlayCanvas, 0, 0);

      // Backpressure to keep GPU encoder queue bounded
      while (videoEncoder.encodeQueueSize > 8) {
        throwIfAborted(signal);
        if (encoderFailure) throw encoderFailure;
        await new Promise((resolve) => window.setTimeout(resolve, 4));
      }

      const frame = new VideoFrame(canvas, {
        timestamp: Math.round(t * 1_000_000),
        duration: frameDurationUs,
      });
      try {
        videoEncoder.encode(frame, { keyFrame: frameIndex % keyFrameInterval === 0 });
      } finally {
        frame.close();
      }

      if (frameIndex % 4 === 0 || frameIndex === totalFrames - 1) {
        const ratio = (frameIndex + 1) / totalFrames;
        onProgress({
          stage: 'encoding',
          percent: 22 + Math.round(ratio * 68),
          message: `GPU 硬件编码中（${frameIndex + 1}/${totalFrames} 帧）`,
        });
      }
    }

    // Encode audio chunks if enabled
    if (audioEncoder && audioDataPrepared) {
      onProgress({ stage: 'encoding', percent: 91, message: '正在编码音频轨道' });
      const { channels, sampleRate, numberOfChannels, totalFrames: totalAudioFrames } = audioDataPrepared;
      const chunkSize = 4096;
      for (let offset = 0; offset < totalAudioFrames; offset += chunkSize) {
        throwIfAborted(signal);
        if (encoderFailure) throw encoderFailure;
        const frames = Math.min(chunkSize, totalAudioFrames - offset);
        const planar = new Float32Array(frames * numberOfChannels);
        for (let ch = 0; ch < numberOfChannels; ch += 1) {
          planar.set(channels[ch].subarray(offset, offset + frames), ch * frames);
        }
        const audioData = new AudioData({
          format: 'f32-planar',
          sampleRate,
          numberOfFrames: frames,
          numberOfChannels,
          timestamp: Math.round((offset / sampleRate) * 1_000_000),
          data: planar,
        });
        try {
          audioEncoder.encode(audioData);
        } finally {
          audioData.close();
        }
      }
      await audioEncoder.flush();
    }

    onProgress({ stage: 'finalizing', percent: 95, message: '正在封装 MP4 文件' });
    await videoEncoder.flush();
    if (encoderFailure) throw encoderFailure;

    muxer.finalize();
    const fileName = `video-compare-${new Date().toISOString().replace(/[:.]/g, '').slice(0, 15)}.mp4`;
    onProgress({ stage: 'completed', percent: 100, message: 'MP4 已生成（GPU 加速）' });

    return {
      blob: new Blob([target.buffer], { type: 'video/mp4' }),
      fileName,
      audioIncluded: Boolean(audioEncoder),
    };
  } finally {
    try {
      if (videoEncoder && videoEncoder.state !== 'closed') videoEncoder.close();
    } catch {
      /* ignore */
    }
    try {
      if (audioEncoder && audioEncoder.state !== 'closed') audioEncoder.close();
    } catch {
      /* ignore */
    }
    for (const entry of loadedVideos) {
      entry.video.pause();
      entry.video.removeAttribute('src');
      entry.video.load();
      URL.revokeObjectURL(entry.url);
    }
  }
}
