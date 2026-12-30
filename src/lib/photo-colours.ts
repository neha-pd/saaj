import { coloursIn, type Colour } from "./colours";

/** Reads a photo in the browser. Returns nothing rather than failing: colours can always be typed. */
export function coloursInPhoto(source: ImageBitmap | HTMLImageElement): Colour[] {
  try {
    const [w, h] = source instanceof HTMLImageElement ? [source.naturalWidth, source.naturalHeight] : [source.width, source.height];
    const scale = Math.min(1, 160 / Math.max(w, h));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(w * scale));
    canvas.height = Math.max(1, Math.round(h * scale));
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    return coloursIn(ctx.getImageData(0, 0, canvas.width, canvas.height).data, canvas.width, canvas.height);
  } catch {
    return [];
  }
}
