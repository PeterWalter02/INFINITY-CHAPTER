import { checkAdminRequest } from "../../../../data/admin-request";
import { coverExtension, maxCoverSize } from "../../../../data/book-cover-files";
import { downloadOpenLibraryCover } from "../../../../data/open-library";

export async function GET(request: Request) {
  const denied = await checkAdminRequest(request);
  if (denied) return denied;

  const rawId = new URL(request.url).searchParams.get("id") ?? "";
  const id = Number(rawId);
  if (!/^[1-9]\d{0,9}$/.test(rawId) || id > 2147483647) {
    return Response.json({ error: "El identificador de portada no es válido." }, { status: 400 });
  }

  try {
    const response = await downloadOpenLibraryCover(id);
    const type = response.headers.get("content-type")?.split(";")[0] ?? "";
    if (!response.ok || !response.body || !coverExtension(type) || Number(response.headers.get("content-length")) > maxCoverSize) {
      await response.body?.cancel();
      throw new Error("Portada no disponible.");
    }
    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let size = 0;
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxCoverSize) {
        await reader.cancel();
        throw new Error("Portada demasiado grande.");
      }
      chunks.push(value);
    }
    if (!size) throw new Error("Portada vacía.");
    const image = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
      image.set(chunk, offset);
      offset += chunk.byteLength;
    }
    return new Response(image, { headers: { "content-type": type, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  } catch {
    return Response.json({ error: "No se pudo copiar la portada de Open Library. Puedes reintentar, subir una imagen o quitar la portada antes de guardar." }, { status: 502 });
  }
}
