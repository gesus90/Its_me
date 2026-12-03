/**
 * Cut-out portrait of the person between the subtitle and the input field of the start page. The person provides it
 * as a local file in `assets/`; the build checks it, copies it into the build and writes its address into the
 * delivered HTML (`scripts/prerender.mjs`). Without a file the start page shows no image block at all.
 */

/** Image types the start page accepts: both support a transparent background. */
export type PortraitType = "webp" | "png";

/** File names the build looks for in `assets/`, in this order. WebP comes first because it is usually smaller. */
export const PORTRAIT_FILES: readonly { name: string; type: PortraitType }[] = [
  { name: "portrait.webp", type: "webp" },
  { name: "portrait.png", type: "png" },
];

/** Smallest accepted size in pixels; the start page shows the image at up to 570 × 380 CSS pixels, also on 3x screens. */
export const PORTRAIT_MIN_SIZE = { width: 1800, height: 1200 } as const;

/** Attribute of the root element that carries the address of the image from the prerendered HTML to React. */
export const PORTRAIT_ATTRIBUTE = "data-portrait";

/** Result of checking a portrait file: its size, or the German message why the build does not take it over. */
export type PortraitCheck = { ok: true; width: number; height: number } | { ok: false; message: string };

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const ADDRESS = /^\.\/portrait-[0-9a-f]{8}\.(webp|png)$/;

function ascii(bytes: Uint8Array, start: number, length: number): string {
  return String.fromCharCode(...bytes.subarray(start, start + length));
}

type Header = { width: number; height: number; alpha: boolean } | null;

/** Size and alpha channel from the PNG header: IHDR comes first, a tRNS chunk before the image data also adds transparency. */
function pngHeader(bytes: Uint8Array): Header {
  if (bytes.length < 33 || PNG_SIGNATURE.some((value, index) => bytes[index] !== value) || ascii(bytes, 12, 4) !== "IHDR") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const colorType = bytes[25];
  let alpha = colorType === 4 || colorType === 6;
  for (let offset = 33; !alpha && offset + 8 <= bytes.length; offset += 12 + view.getUint32(offset)) {
    const chunk = ascii(bytes, offset + 4, 4);
    if (chunk === "IDAT" || chunk === "IEND") break;
    alpha = chunk === "tRNS";
  }
  return { width: view.getUint32(16), height: view.getUint32(20), alpha };
}

/**
 * Size and alpha channel from the WebP header. Lossless (`VP8L`) and extended (`VP8X`) files carry an alpha flag; simple
 * lossy files (`VP8 `) cannot be transparent.
 */
function webpHeader(bytes: Uint8Array): Header {
  if (bytes.length < 30 || ascii(bytes, 0, 4) !== "RIFF" || ascii(bytes, 8, 4) !== "WEBP") return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const chunk = ascii(bytes, 12, 4);
  if (chunk === "VP8X") {
    const size = (offset: number) => 1 + (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16));
    return { width: size(24), height: size(27), alpha: (bytes[20] & 0x10) !== 0 };
  }
  if (chunk === "VP8L" && bytes[20] === 0x2f) {
    const bits = view.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1, alpha: ((bits >>> 28) & 1) === 1 };
  }
  // A simple lossy file has no alpha channel, so its size no longer matters.
  if (chunk === "VP8 ") return { width: 0, height: 0, alpha: false };
  return null;
}

/**
 * Checks the requirements for the image file from its header: the expected type, a transparent background, the format
 * 3:2 (at most 1 % deviation) and at least 1800 × 1200 px. The image itself is neither decoded nor changed.
 */
export function checkPortrait(bytes: Uint8Array, type: PortraitType): PortraitCheck {
  const header = type === "png" ? pngHeader(bytes) : webpHeader(bytes);
  if (header === null) return { ok: false, message: `Die Datei ist keine gültige ${type === "png" ? "PNG" : "WebP"}-Datei.` };
  const { width, height, alpha } = header;
  const size = `${width} × ${height} px`;
  if (!alpha) return { ok: false, message: "Das Bild braucht einen transparenten Hintergrund (Alphakanal)." };
  if (Math.abs(width / height - 1.5) > 0.015) return { ok: false, message: `Das Bild muss im Format 3:2 sein, es hat ${size}.` };
  if (width < PORTRAIT_MIN_SIZE.width || height < PORTRAIT_MIN_SIZE.height) {
    return { ok: false, message: `Das Bild muss mindestens ${PORTRAIT_MIN_SIZE.width} × ${PORTRAIT_MIN_SIZE.height} px groß sein, es hat ${size}.` };
  }
  return { ok: true, width, height };
}

/**
 * Address of the copy in the build, relative to the page. `hash` is the start of a hex hash of the content, so that a new
 * image gets a new address and no browser keeps showing the old one.
 */
export function portraitAddress(type: PortraitType, hash: string): string {
  const address = `./portrait-${hash}.${type}`;
  if (!ADDRESS.test(address)) throw new Error("Die Adresse des Bildes braucht einen Hash aus acht Hexadezimalziffern.");
  return address;
}

/**
 * The address the build has written into the root element, or `null` without an image. Only a file name from
 * `portraitAddress` counts, so the start page never loads an image from another server.
 */
export function readPortrait(root: Element): string | null {
  const address = root.getAttribute(PORTRAIT_ATTRIBUTE) ?? "";
  return ADDRESS.test(address) ? address : null;
}
