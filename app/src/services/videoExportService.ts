import { tryExportVideoWithWebCodecs } from '../features/videoCompare/webCodecsExporter';
import type {
  BrowserVideoExportRequest,
  VideoExportProgress,
  VideoExportResult,
} from '../features/videoCompare/types';

export interface VideoExportTask {
  promise: Promise<VideoExportResult>;
  cancel: () => void;
}

const isAbortError = (error: unknown) =>
  error instanceof DOMException && error.name === 'AbortError';

export function startVideoExport(
  request: BrowserVideoExportRequest,
  onProgress: (progress: VideoExportProgress) => void,
): VideoExportTask {
  const controller = new AbortController();
  let cancelFallback: (() => void) | null = null;

  const promise = (async () => {
    try {
      const fastResult = await tryExportVideoWithWebCodecs(request, onProgress, controller.signal);
      if (fastResult) return fastResult;
    } catch (error) {
      if (controller.signal.aborted || isAbortError(error)) {
        throw new DOMException('导出已取消', 'AbortError');
      }
      // Hardware encoder failed mid-flight on this device; fall back to FFmpeg WASM cleanly.
      console.warn('[video-export] WebCodecs hardware export unavailable, falling back to FFmpeg WASM:', error);
    }

    if (controller.signal.aborted) {
      throw new DOMException('导出已取消', 'AbortError');
    }

    const { cancelBrowserVideoExport, exportVideoInBrowser } = await import(
      '../features/videoCompare/browserExporter'
    );
    cancelFallback = cancelBrowserVideoExport;
    return exportVideoInBrowser(request, onProgress, controller.signal);
  })();

  return {
    promise,
    cancel: () => {
      controller.abort();
      cancelFallback?.();
    },
  };
}

export function downloadVideoExport(result: VideoExportResult): void {
  const url = URL.createObjectURL(result.blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = result.fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}
