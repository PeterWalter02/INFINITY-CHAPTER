import { httpsUrl } from "./catalog";
import type { CompletionEdition, SearchQuery } from "./book-completion";
import { cached, cacheKey, remember } from "./search-cache";
import { fetchJson, SourceError } from "./search-http";
import { normalizeIsbn } from "./isbn";

type JsonVolume = {
  id?: string;
  volumeInfo?: {
    title?: string; subtitle?: string; authors?: string[]; publisher?: string; publishedDate?: string;
    description?: string; language?: string; pageCount?: number; averageRating?: number; ratingsCount?: number;
    industryIdentifiers?: { type?: string; identifier?: string }[];
    imageLinks?: Record<string, unknown>; infoLink?: string; canonicalVolumeLink?: string;
  };
};

const source = "Google Books" as const;

function phrase(value: string) { return value.replace(/["\\]+/g, " ").replace(/\s+/g, " ").trim(); }

function text(value: unknown, length: number) {
  return typeof value === "string" ? value.trim().slice(0, length).trimEnd() || undefined : undefined;
}

function cleanSynopsis(value: unknown) {
  const raw = text(value, 6000);
  if (!raw) return;
  const decoded = raw.replace(/<br\s*\/?>/gi, "\n").replace(/<\/?[^>]+>/g, "")
    .replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/\n{3,}/g, "\n\n").trim();
  return decoded.slice(0, 2500).trimEnd() || undefined;
}

function coverCandidates(links: Record<string, unknown> | undefined) {
  if (!links) return [];
  const urls: string[] = [];
  for (const key of ["extraLarge", "large", "medium", "small", "thumbnail", "smallThumbnail"]) {
    const raw = text(links[key], 2048);
    if (!raw) continue;
    const url = raw.replace(/^http:\/\//i, "https://").replace(/&edge=curl/i, "");
    if (!httpsUrl(url) || urls.includes(url)) continue;
    urls.push(url);
  }
  return urls.map((url) => ({ url, source }));
}

export async function searchGoogleBooks(query: SearchQuery, signal?: AbortSignal): Promise<CompletionEdition[]> {
  const isbn = query.isbn ? normalizeIsbn(query.isbn) : undefined;
  const title = query.title.trim();
  const author = query.author.trim();
  const q = isbn ? `isbn:${isbn}` : query.titleOnly ? `intitle:"${phrase(title)}"`
    : `intitle:"${phrase(title)}" inauthor:"${phrase(author)}"`;
  const params = new URLSearchParams({ q, printType: "books", maxResults: "10", country: "ES",
    fields: "totalItems,items(id,volumeInfo(title,subtitle,authors,industryIdentifiers,publisher,publishedDate,pageCount,language,description,averageRating,ratingsCount,imageLinks(thumbnail,small,medium,large,extraLarge,smallThumbnail),canonicalVolumeLink,infoLink))" });
  const key = process.env.GOOGLE_BOOKS_API_KEY;
  const cache = cacheKey("google", q);
  const hit = cached<CompletionEdition[]>(cache);
  if (hit) return hit;

  const url = new URL("https://www.googleapis.com/books/v1/volumes");
  url.search = params.toString();
  const payload = await fetchJson<{ totalItems?: number; items?: JsonVolume[] }>(url, source,
    { headers: key ? { "x-goog-api-key": key } : {} }, { signal, retries: 1, timeout: 7000 });
  if (typeof payload.totalItems !== "number") throw new SourceError(source, "Google Books devolvió una respuesta inesperada.");
  const candidates = (payload.items ?? []).flatMap(({ id, volumeInfo: info }): CompletionEdition[] => {
    const titleValue = text(info?.title, 140);
    if (!info || !titleValue || typeof id !== "string" || !/^[\w-]{1,40}$/.test(id)) return [];
    const isbns = (info.industryIdentifiers ?? []).flatMap(({ type, identifier }) =>
      (type === "ISBN_10" || type === "ISBN_13") && typeof identifier === "string" ? normalizeIsbn(identifier) ?? [] : []);
    if (isbn && isbns.length && !isbns.includes(isbn)) return [];
    const year = /^(\d{4})(?:-\d{2}(?:-\d{2})?)?$/.exec(info.publishedDate ?? "")?.[1];
    const pageCount = info.pageCount;
    const synopsis = cleanSynopsis(info.description);
    const language = text(info.language, 60);
    const link = httpsUrl(info.canonicalVolumeLink ?? info.infoLink ?? "");
    const score = info.averageRating;
    const votes = info.ratingsCount;
    const canRate = link && typeof score === "number" && Number.isFinite(score) && score >= 1 && score <= 5
      && typeof votes === "number" && votes >= 10;
    const subtitle = text(info.subtitle, 140);
    const authorValue = text(info.authors?.join(", "), 100) ?? "";
    return [{ id: `google:${id}`, source, url: link?.href ?? `https://books.google.com/books?id=${id}`,
      title: titleValue, author: authorValue, isbn: isbn ?? isbns[0], subtitle,
      alternateTitles: subtitle ? [subtitle] : [],
      publisher: text(info.publisher, 200), publicationYear: Number(year) || undefined, language,
      pageCount: pageCount && Number.isInteger(pageCount) && pageCount > 0 && pageCount <= 1000000 ? pageCount : undefined,
      synopsis, synopsisLanguage: synopsis ? language : undefined,
      rating: canRate ? Math.round(score * 100) / 100 : undefined,
      ratingSourceUrl: canRate ? link.href : undefined,
      coverCandidates: coverCandidates(info.imageLinks),
      fieldSources: {
        ...(synopsis ? { synopsis: source } : {}),
        ...(link && canRate ? { rating: source, ratingSourceUrl: source } : {}),
        ...(language ? { language: source } : {}),
        ...(text(info.publisher, 200) ? { publisher: source } : {}),
      },
      strategy: query.strategy, titleOnly: query.titleOnly,
    }];
  });
  remember(cache, candidates);
  return candidates;
}

