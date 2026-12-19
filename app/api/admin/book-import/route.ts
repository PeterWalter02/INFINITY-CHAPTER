import { checkAdminRequest } from "../../../../data/admin-request";
import { maxImportBytes } from "../../../../data/book-import";
import { parseBookCsv } from "../../../../data/book-import-csv";

export async function POST(request: Request) {
  const denied = await checkAdminRequest(request);
  if (denied) return denied;

  if (request.headers.get("content-type")?.split(";")[0] !== "text/csv" || !request.body) {
    return Response.json({ error: "Selecciona un archivo CSV UTF-8." }, { status: 415 });
  }
  const tooLarge = () => Response.json({ error: "El archivo supera el límite de 512 KB." }, { status: 413 });
  if (Number(request.headers.get("content-length")) > maxImportBytes) return tooLarge();

  const reader = request.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > maxImportBytes) {
        await reader.cancel();
        return tooLarge();
      }
      text += decoder.decode(value, { stream: true });
    }
    text += decoder.decode();
  } catch {
    return Response.json({ error: "No se pudo leer el archivo. Expórtalo como CSV UTF-8 y vuelve a intentarlo." }, { status: 400 });
  }

  try {
    return Response.json(parseBookCsv(text), { headers: { "cache-control": "no-store" } });
  } catch (reason) {
    return Response.json({ error: reason instanceof Error ? reason.message : "El CSV no es válido." }, { status: 400 });
  }
}
