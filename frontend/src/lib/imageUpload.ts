/**
 * Client-side image downsizing before upload.
 *
 * Wall-panel photo uploads used to send full-resolution phone photos (5-12 MB)
 * as base64 over the HA WebSocket. Resizing/compressing on a canvas keeps the
 * payload small and makes the photo grid / sleep slideshow load faster.
 */

export interface CompressImageOptions {
  maxDimension?: number;
  quality?: number;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error(`Failed reading ${file.name}`));
    reader.readAsDataURL(file);
  });
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not decode image"));
    img.src = src;
  });
}

export async function fileToCompressedDataUrl(
  file: File,
  opts: CompressImageOptions = {},
): Promise<string> {
  const { maxDimension = 2048, quality = 0.85 } = opts;
  const rawDataUrl = await readFileAsDataUrl(file);
  if (!rawDataUrl.startsWith("data:image/")) {
    throw new Error(`Unsupported image data in ${file.name}`);
  }
  if (typeof document === "undefined") return rawDataUrl;
  // SVG and GIF may animate or scale cleanly; leave them untouched.
  if (file.type === "image/svg+xml" || file.type === "image/gif") return rawDataUrl;

  try {
    const img = await loadImage(rawDataUrl);
    const naturalWidth = img.naturalWidth || img.width;
    const naturalHeight = img.naturalHeight || img.height;
    if (!naturalWidth || !naturalHeight) return rawDataUrl;
    const scale = Math.min(1, maxDimension / Math.max(naturalWidth, naturalHeight));
    if (scale === 1 && file.size <= 600 * 1024) return rawDataUrl;

    const width = Math.max(1, Math.round(naturalWidth * scale));
    const height = Math.max(1, Math.round(naturalHeight * scale));
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return rawDataUrl;
    // Fill white so transparent PNGs don't turn black when encoded as JPEG.
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    let out = canvas.toDataURL("image/webp", quality);
    if (!out.startsWith("data:image/webp")) {
      out = canvas.toDataURL("image/jpeg", quality);
    }
    if (!out.startsWith("data:image/")) return rawDataUrl;
    return out.length < rawDataUrl.length ? out : rawDataUrl;
  } catch {
    return rawDataUrl;
  }
}
