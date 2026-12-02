/**
 * Adaptive client-side image compression for low-bandwidth merchant uploads.
 * Resizes proportionally inside maxDimension and iteratively steps quality down
 * until output fits under maxBytes (default 70 KB WebP, JPEG fallback).
 */
export interface ImageCompressionOptions {
  maxDimension?: number;
  maxBytes?: number;
  targetWidth?: number;
  targetHeight?: number;
  fit?: 'contain' | 'cover';
  minAspectRatio?: number;
  maxAspectRatio?: number;
  aspectLabel?: string;
}

export async function compressProductImageFile(
  file: File,
  options: ImageCompressionOptions = {}
): Promise<{ dataUrl: string; byteSize: number; format: 'webp' | 'jpeg' }> {
  const maxDimension = options.maxDimension ?? 720;
  const maxBytes = options.maxBytes ?? 70 * 1024;

  const bitmap = await createImageBitmap(file);
  try {
    const ratio = bitmap.width / Math.max(1, bitmap.height);
    if (
      (options.minAspectRatio !== undefined && ratio < options.minAspectRatio) ||
      (options.maxAspectRatio !== undefined && ratio > options.maxAspectRatio)
    ) {
      throw new Error(
        `Invalid aspect ratio (${ratio.toFixed(2)}:1). Please upload a ${options.aspectLabel || 'matching'} image.`
      );
    }

    const canvas = document.createElement('canvas');
    let width: number;
    let height: number;
    let drawX = 0;
    let drawY = 0;
    let drawW: number;
    let drawH: number;

    if (options.targetWidth && options.targetHeight) {
      width = options.targetWidth;
      height = options.targetHeight;
      const fitScale = options.fit === 'cover'
        ? Math.max(width / bitmap.width, height / bitmap.height)
        : Math.min(width / bitmap.width, height / bitmap.height);
      drawW = Math.max(1, Math.round(bitmap.width * fitScale));
      drawH = Math.max(1, Math.round(bitmap.height * fitScale));
      drawX = Math.round((width - drawW) / 2);
      drawY = Math.round((height - drawH) / 2);
    } else {
      const scale = Math.min(1, maxDimension / Math.max(bitmap.width, bitmap.height));
      width = Math.max(1, Math.round(bitmap.width * scale));
      height = Math.max(1, Math.round(bitmap.height * scale));
      drawW = width;
      drawH = height;
    }

    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(bitmap, drawX, drawY, drawW, drawH);

    let dataUrl = '';
    let format: 'webp' | 'jpeg' = 'webp';
    for (const q of [0.82, 0.72, 0.6, 0.48]) {
      dataUrl = canvas.toDataURL('image/webp', q);
      if (!dataUrl.startsWith('data:image/webp')) {
        format = 'jpeg';
        dataUrl = canvas.toDataURL('image/jpeg', q);
      }
      if (dataUrl.length <= maxBytes * 1.37) {
        break;
      }
    }

    const base64Part = dataUrl.split(',')[1] || '';
    const byteSize = Math.floor((base64Part.length * 3) / 4);
    return { dataUrl, byteSize, format };
  } finally {
    bitmap.close?.();
  }
}

