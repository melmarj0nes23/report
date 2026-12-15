export interface CompressedImageResult {
  blob: Blob;
  mimeType: 'image/webp' | 'image/jpeg';
  originalBytes: number;
  compressedBytes: number;
  previewUrl: string;
}

export interface ValidatedVideoResult {
  file: File;
  mimeType: string;
  sizeBytes: number;
  durationSeconds: number;
  previewUrl: string;
}

export async function compressImageToWebP(
  file: File,
  maxDimension = 1600,
  quality = 0.8
): Promise<CompressedImageResult> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
  const width = Math.max(1, Math.round(bitmap.width * scale));
  const height = Math.max(1, Math.round(bitmap.height * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context is unavailable.');
  ctx.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();

  const webpBlob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/webp', quality)
  );

  const blob =
    webpBlob && webpBlob.type === 'image/webp'
      ? webpBlob
      : await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Failed to encode image.'))),
            'image/jpeg',
            quality
          )
        );

  return {
    blob,
    mimeType: blob.type === 'image/webp' ? 'image/webp' : 'image/jpeg',
    originalBytes: file.size,
    compressedBytes: blob.size,
    previewUrl: URL.createObjectURL(blob),
  };
}

export async function validateVideoClip(
  file: File,
  maxDurationSec = 15,
  maxBytes = 25 * 1024 * 1024
): Promise<ValidatedVideoResult> {
  if (file.size > maxBytes) {
    throw new Error(`Video is ${(file.size / (1024 * 1024)).toFixed(1)} MB. Maximum allowed is 25 MB.`);
  }

  const previewUrl = URL.createObjectURL(file);
  const durationSeconds = await new Promise<number>((resolve, reject) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.onloadedmetadata = () => {
      resolve(video.duration);
    };
    video.onerror = () => {
      reject(new Error('Could not read video metadata. Please use MP4, WebM, or MOV.'));
    };
    video.src = previewUrl;
  });

  if (!Number.isFinite(durationSeconds) || durationSeconds > maxDurationSec + 0.5) {
    URL.revokeObjectURL(previewUrl);
    throw new Error(`Video is ${Math.ceil(durationSeconds)}s long. Maximum allowed is ${maxDurationSec}s.`);
  }

  return {
    file,
    mimeType: file.type || 'video/mp4',
    sizeBytes: file.size,
    durationSeconds: Number(durationSeconds.toFixed(1)),
    previewUrl,
  };
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
