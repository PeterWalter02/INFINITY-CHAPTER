const allowedHosts = new Set(["covers.openlibrary.org", "books.google.com", "books.google.es", "books.googleusercontent.com"]);
export const maxCoverSize = 5 * 1024 * 1024;
export const minCoverSide = 200;
export const coverTypes = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
const types = coverTypes;

function read16(bytes: Uint8Array, offset: number) { return (bytes[offset] << 8) | bytes[offset + 1]; }
function read24(bytes: Uint8Array, offset: number) { return (bytes[offset] << 16) | (bytes[offset + 1] << 8) | bytes[offset + 2]; }

export function inspectImage(bytes: Uint8Array, type: string) {
  if (!Object.hasOwn(types, type) || bytes.length < 32) return;
  if (type === "image/png" && bytes.subarray(0, 8).join(",") === "137,80,78,71,13,10,26,10") {
    return { width: read16(bytes, 16), height: read16(bytes, 20) };
  }
  if (type === "image/jpeg" && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let offset = 2;
    while (offset + 9 < bytes.length) {
      if (bytes[offset] !== 0xff) { offset++; continue; }
      while (bytes[offset] === 0xff) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
      const length = read16(bytes, offset);
      if (length < 2 || offset + length > bytes.length) break;
      const frame = marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker);
      if (frame) return { width: read16(bytes, offset + 5), height: read16(bytes, offset + 3) };
      offset += length;
    }
  }
  if (type === "image/webp" && String.fromCharCode(...bytes.subarray(0, 4)) === "RIFF" && String.fromCharCode(...bytes.subarray(8, 12)) === "WEBP") {
    const chunk = String.fromCharCode(...bytes.subarray(12, 16));
    if (chunk === "VP8X" && bytes.length > 30) return { width: 1 + read24(bytes, 24), height: 1 + read24(bytes, 27) };
    if (chunk === "VP8 " && bytes.length > 30) return { width: read16(bytes, 26) & 0x3fff, height: read16(bytes, 28) & 0x3fff };
    if (chunk === "VP8L" && bytes.length > 25) {
      const width = 1 + (((bytes[22] & 0x3f) << 8) | bytes[21]);
      const height = 1 + (((bytes[24] & 0x0f) << 10) | (bytes[23] << 2) | ((bytes[22] & 0xc0) >> 6));
      return { width, height };
    }
  }
}

export function allowedCoverUrl(url: URL) {
  return url.protocol === "https:" && !url.username && !url.password && !url.port && allowedHosts.has(url.hostname);
}

export async function validateCoverUrl(raw: string, signal?: AbortSignal) {
  let url: URL;
  try { url = new URL(raw); } catch { return { error: "URL de portada no válida." }; }
  if (!allowedCoverUrl(url)) return { error: "Dominio de portada no permitido." };
  for (let hop = 0; hop < 3; hop++) {
    let response: Response;
    try {
      response = await fetch(url, {
        headers: { "User-Agent": "Infinity-Chapter cover check", Accept: "image/jpeg,image/png,image/webp" },
        redirect: "manual", cache: "no-store",
        signal: signal ? AbortSignal.any([signal, AbortSignal.timeout(7000)]) : AbortSignal.timeout(7000),
      });
    } catch { return { error: "No se pudo comprobar la portada." }; }
    if ([301, 302, 303, 307, 308].includes(response.status)) {
      const location = response.headers.get("location");
      await response.body?.cancel();
      if (!location) return { error: "Redirección de portada no válida." };
      const next = new URL(location, url);
      if (!allowedCoverUrl(next)) return { error: "Redirección de portada no permitida." };
      url = next;
      continue;
    }
    const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
    if (!response.ok || !response.body || !Object.hasOwn(types, type)) { await response.body?.cancel(); return { error: "La portada no está disponible o no es JPG, PNG o WebP." }; }
    if (Number(response.headers.get("content-length")) > maxCoverSize) { await response.body?.cancel(); return { error: "La portada supera los 5 MB." }; }
    let bytes: Uint8Array;
    try { bytes = new Uint8Array(await response.arrayBuffer()); }
    catch { return { error: "No se pudo descargar la portada." }; }
    if (!bytes.length || bytes.length > maxCoverSize) return { error: "La portada está vacía o supera los 5 MB." };
    const size = inspectImage(bytes, type);
    if (!size || size.width < minCoverSide || size.height < minCoverSide) return { error: `Resolución insuficiente (${size?.width ?? 0}×${size?.height ?? 0}).` };
    return { url: url.href, type, width: size.width, height: size.height };
  }
  return { error: "Demasiadas redirecciones de portada." };
}
