import { checkAdminRequest } from "../../../../data/admin-request";
import { type CompletionIdentity, type CompletionSearch } from "../../../../data/book-completion";
import { searchCompletion } from "../../../../data/book-search";
import { normalizeIsbn } from "../../../../data/isbn";
import { openLibraryCompletionDetails, validEditionId, validWorkId } from "../../../../data/open-library";

export async function GET(request: Request) {
  const denied = await checkAdminRequest(request);
  if (denied) return denied;

  const params = new URL(request.url).searchParams;
  const title = params.get("title")?.trim() ?? "";
  const author = params.get("author")?.trim() ?? "";
  const work = params.get("work");
  const edition = params.get("edition") ?? undefined;
  const rawIsbn = params.get("isbn");
  const isbn = rawIsbn && rawIsbn.length <= 32 ? normalizeIsbn(rawIsbn) : undefined;
  const wide = params.get("wide") === "1";
  const hasIdentity = !!title && (!!author || wide) && title.length <= 140 && author.length <= 100;
  if ((rawIsbn && !isbn) || (work !== null ? !validWorkId(work) || (!!edition && !validEditionId(edition))
    : !hasIdentity)) {
    return Response.json({ error: "Identificadores o datos del libro no válidos." }, { status: 400 });
  }

  try {
    const book: CompletionIdentity = { title, author, isbn };
    if (work) return Response.json(await openLibraryCompletionDetails(work, edition, isbn, params.get("rating") === "1",
      hasIdentity ? book : undefined, request.signal));
    const result: CompletionSearch = await searchCompletion(book, {
      wide, refresh: params.get("refresh") === "1", signal: request.signal,
    });
    if (!result.candidates.length && !result.warnings.length && !result.diagnostic.steps.length) {
      return Response.json({ ...result, warnings: ["No se pudo completar la búsqueda con las fuentes disponibles."] }, { status: 502 });
    }
    return Response.json(result);
  } catch (error) {
    if (request.signal.aborted) return Response.json({ error: "Búsqueda cancelada." }, { status: 499 });
    return Response.json({ error: error instanceof Error ? error.message : "No se pudo recuperar el resultado de la búsqueda." }, { status: 502 });
  }
}

