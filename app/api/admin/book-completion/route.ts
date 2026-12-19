import { checkAdminRequest } from "../../../../data/admin-request";
import { normalizeCompletionText, rankCompletionEditions, type CompletionIdentity, type CompletionSearch } from "../../../../data/book-completion";
import { searchGoogleBooks } from "../../../../data/google-books";
import { normalizeIsbn } from "../../../../data/isbn";
import { openLibraryCompletionDetails, searchOpenLibraryEditions, validEditionId, validWorkId } from "../../../../data/open-library";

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
  const hasIdentity = !!title && !!author && title.length <= 140 && author.length <= 100;
  if ((rawIsbn && !isbn) || (work !== null ? !validWorkId(work) || (!!edition && !validEditionId(edition))
    : !hasIdentity)) {
    return Response.json({ error: "Identificadores o datos del libro no válidos." }, { status: 400 });
  }

  try {
    const book: CompletionIdentity = { title, author, isbn };
    if (work) return Response.json(await openLibraryCompletionDetails(work, edition, isbn, params.get("rating") === "1", hasIdentity ? book : undefined));
    const warnings: string[] = [];
    const search = async <T>(run: () => Promise<T[]>, fallback: string) => {
      try { return await run(); }
      catch (error) { warnings.push(error instanceof Error ? error.message : fallback); return []; }
    };
    const candidates = await search(() => searchOpenLibraryEditions(book), "No se pudo consultar Open Library.");
    const expected = (value: CompletionIdentity) => normalizeCompletionText(value.title) === normalizeCompletionText(title)
      && normalizeCompletionText(value.author) === normalizeCompletionText(author);
    if (process.env.GOOGLE_BOOKS_API_KEY && !candidates.some((candidate) => candidate.editionId && (isbn || expected(candidate)))) {
      candidates.push(...await search(() => searchGoogleBooks(book), "No se pudo consultar Google Books."));
    }
    const result: CompletionSearch = { ...rankCompletionEditions(book, candidates), warnings };
    return Response.json(result);
  } catch (error) {
    return Response.json({ error: error instanceof Error ? error.message : "No se pudo recuperar el resultado de la búsqueda." }, { status: 502 });
  }
}
