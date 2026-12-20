export const coverExtensions = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" } as const;
export const maxCoverSize = 5 * 1024 * 1024;
export const minCoverSide = 200;

export function coverExtension(type: string) {
  return Object.hasOwn(coverExtensions, type) ? coverExtensions[type as keyof typeof coverExtensions] : undefined;
}

export async function validateCover(file: File) {
  if (!coverExtension(file.type)) throw new Error("Elige una imagen JPG, PNG o WebP.");
  if (file.size > maxCoverSize) throw new Error("La imagen no puede superar los 5 MB.");

  try {
    const bitmap = await createImageBitmap(file);
    const valid = bitmap.width >= minCoverSide && bitmap.height >= minCoverSide;
    bitmap.close();
    if (!valid) throw new Error("La imagen es demasiado pequeña.");
  } catch (error) {
    if (error instanceof Error && error.message === "La imagen es demasiado pequeña.") throw error;
    throw new Error("No se pudo abrir la imagen. Prueba con otro archivo.");
  }
}

export async function downloadImportCover(url: string) {
  const unavailable = "No se pudo descargar la portada. Prueba con otra URL directa que permita la descarga desde el navegador o deja el campo vacío.";
  let response: Response;
  try {
    response = await fetch(url, {
      mode: "cors", credentials: "omit", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(10000),
    });
  } catch {
    throw new Error(unavailable);
  }
  if (!response.ok || !response.body || !response.url.startsWith("https://")) {
    await response.body?.cancel();
    throw new Error(unavailable);
  }

  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  const extension = coverExtension(type);
  if (!extension || Number(response.headers.get("content-length")) > maxCoverSize) {
    await response.body.cancel();
    throw new Error("La URL debe apuntar a una imagen JPG, PNG o WebP de hasta 5 MB.");
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxCoverSize) {
        await reader.cancel();
        break;
      }
      chunks.push(value);
    }
  } catch {
    throw new Error(unavailable);
  }
  if (size > maxCoverSize) throw new Error("La imagen no puede superar los 5 MB.");
  if (!size) throw new Error(unavailable);

  const image = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    image.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const file = new File([image], `portada.${extension}`, { type });
  await validateCover(file);
  return file;
}
