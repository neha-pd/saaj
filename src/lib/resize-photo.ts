import { coloursInPhoto } from "./photo-colours";

/** Shrinks a phone photo in the browser before upload: one full size, one small for cards. */
async function draw(source: ImageBitmap, longest: number, type = "image/webp", quality = 0.84) {
  const scale = Math.min(1, longest / Math.max(source.width, source.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(source.width * scale);
  canvas.height = Math.round(source.height * scale);
  canvas.getContext("2d")!.drawImage(source, 0, 0, canvas.width, canvas.height);
  const make = (type: string, quality: number) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, quality));
  // Older iPhones can't write WebP and quietly return PNG, which is far bigger. Use JPEG there.
  let blob = await make(type, quality);
  if (!blob || blob.type !== type) blob = await make("image/jpeg", 0.86);
  if (!blob) throw new Error("This phone couldn't prepare that photo. Try another one.");
  return { blob, width: canvas.width, height: canvas.height };
}

/** `look`: also a tiny copy, for chat to look at. */
export async function photoForm(file: File, alt: string, look = false) {
  let source: ImageBitmap;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error(`${file.name} isn't a photo this browser can open. Use a JPG, PNG or WebP.`);
  }
  try {
    const [full, small] = [await draw(source, 1800), await draw(source, 720)];
    const form = new FormData();
    form.set("full", full.blob, "full");
    form.set("small", small.blob, "small");
    if (look) form.set("look", (await draw(source, 400, "image/jpeg", 0.65)).blob, "look");
    form.set("width", String(full.width));
    form.set("height", String(full.height));
    form.set("alt", alt);
    // The server uses these to fill in the saree's colours when it has none yet.
    form.set("colours", JSON.stringify(coloursInPhoto(source)));
    return form;
  } finally {
    source.close();
  }
}
