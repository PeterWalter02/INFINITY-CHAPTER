import { checkAdminRequest } from "../../../../data/admin-request";
import { coverTypes, allowedCoverUrl, inspectImage, maxCoverSize, minCoverSide } from "../../../../data/cover-validation";
import { downloadOpenLibraryCover } from "../../../../data/open-library";

const unavailable = "No se pudo copiar la portada. Puedes reintentar, subir otra imagen o quitar la portada antes de guardar.";

function failure(message = unavailable) {
  return Response.json({ error: message }, { status: 502 });
}

async function readImage(response: Response) {
  const type = response.headers.get("content-type")?.split(";")[0].trim().toLowerCase() ?? "";
  if (!response.ok || !response.body || !Object.hasOwn(coverTypes, type) || Number(response.headers.get("content-length")) > maxCoverSize) {
    await response.body?.cancel();
    throw new Error("Portada no disponible.");
  }
  const bytes = new Uint8Array(await response.arrayBuffer());
  if (!bytes.length || bytes.length > maxCoverSize) throw new Error("Portada vacía o demasiado grande.");
  const size = inspectImage(bytes, type);
  if (!size || size.width < minCoverSide || size.height < minCoverSide) throw new Error("Resolución de portada insuficiente.");
  return { bytes, type };
}

export async function GET(request: Request) {
  const denied = await checkAdminRequest(request);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const rawId = params.get("id") ?? "";
  const rawUrl = params.get("url") ?? "";
  const size = ["S", "M", "L"].includes(params.get("size") ?? "") ? params.get("size") as "S" | "M" | "L" : undefined;
  if ((!rawId && !rawUrl) || (rawId && rawUrl)) return Response.json({ error: "Portada no válida." }, { status: 400 });
  let id: number | undefined;
  if (rawId) {
    id = Number(rawId);
    if (!/^[1-9]\d{0,9}$/.test(rawId) || id > 2147483647) return Response.json({ error: "El identificador de portada no es válido." }, { status: 400 });
  }
  let url: URL | undefined;
  if (rawUrl) {
    try { url = new URL(rawUrl); } catch { return Response.json({ error: "URL de portada no válida." }, { status: 400 }); }
    if (!allowedCoverUrl(url)) return Response.json({ error: "Dominio de portada no permitido." }, { status: 400 });
  }

  try {
    let response: Response | undefined;
    if (id) response = await downloadOpenLibraryCover(id, size ?? "M");
    else {
      let current = url!;
      for (let hop = 0; hop < 3; hop++) {
        response = await fetch(current, {
          headers: { "User-Agent": "Infinity-Chapter cover copy", Accept: "image/jpeg,image/png,image/webp" },
          redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(10000),
        });
        if ([301, 302, 303, 307, 308].includes(response.status)) {
          const location = response.headers.get("location");
          await response.body?.cancel();
          if (!location) return failure();
          const next = new URL(location, current);
          if (!allowedCoverUrl(next)) return failure("La portada redirige a un dominio no permitido.");
          current = next;
          continue;
        }
        break;
      }
      if (!response) return failure();
    }
    if (!response) return failure();
    const image = await readImage(response);
    return new Response(image.bytes, { headers: { "content-type": image.type, "cache-control": "no-store", "x-content-type-options": "nosniff" } });
  } catch {
    return failure();
  }
}
