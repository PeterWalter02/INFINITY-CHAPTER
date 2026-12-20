import { checkAdminRequest } from "../../../../data/admin-request";
import { compactIsbn, normalizeIsbn } from "../../../../data/isbn";
import type { SearchQuery } from "../../../../data/book-completion";
import { openLibraryDetails, searchOpenLibrary, validEditionId, validWorkId } from "../../../../data/open-library";

export async function GET(request: Request) {
  const denied = await checkAdminRequest(request);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const work = params.get("work");
  const edition = params.get("edition");

  try {
    if (work !== null) {
      if (!validWorkId(work) || (edition !== null && !validEditionId(edition))) {
        return Response.json({ error: "El identificador de Open Library no es válido." }, { status: 400 });
      }
      return Response.json(await openLibraryDetails(work, edition ?? undefined));
    }

    const query = params.get("q")?.trim() ?? "";
    const author = params.get("author")?.trim() ?? "";
    if (query.length < 2 || query.length > 140 || author.length > 100) {
      return Response.json({ error: "Escribe un ISBN o un título de entre 2 y 140 caracteres." }, { status: 400 });
    }
    const compact = compactIsbn(query);
    const isbn = normalizeIsbn(query);
    if (/^(\d{9}[\dX]|\d{13})$/.test(compact) && !isbn) {
      return Response.json({ error: "El ISBN no es válido. Comprueba los números e inténtalo de nuevo." }, { status: 400 });
    }
    const search: SearchQuery = {
      title: query, author, isbn: isbn ?? undefined,
      strategy: "legacy", titleOnly: !author,
    };
    return Response.json(await searchOpenLibrary(search, request.signal));
  } catch {
    return Response.json({ error: "Open Library no está disponible ahora. Reintenta o usa «Nuevo libro» para rellenar la ficha a mano." }, { status: 502 });
  }
}
