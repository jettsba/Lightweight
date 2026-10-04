/**
 * A picked photo, made ready on the phone: centre-cropped to a square (every exercise photo is
 * square, the owner's call), scaled to at most 1200 px and re-encoded as JPEG. Re-encoding
 * through a canvas also drops the EXIF — GPS included — which a public plan would otherwise
 * hand to anyone with its code. Quality steps down until it fits the upload limit.
 */
const SIDE = 1200;
const LIMIT = 880_000;

export async function squarePhoto(file: File): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const side = Math.min(bitmap.width, bitmap.height);
  const out = Math.min(SIDE, side);
  const canvas = document.createElement('canvas');
  canvas.width = out;
  canvas.height = out;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas');
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bitmap, (bitmap.width - side) / 2, (bitmap.height - side) / 2, side, side, 0, 0, out, out);
  bitmap.close();
  for (const q of [0.82, 0.72, 0.6, 0.5]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/jpeg', q));
    if (blob && blob.size <= LIMIT) return blob;
  }
  throw new Error('photo too large');
}

export const mediaUrl = (id: string) => `/api/media/${id}`;
