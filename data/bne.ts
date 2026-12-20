import type { CompletionEdition, SearchQuery } from "./book-completion";
import { stripTitleExtras } from "./book-completion";
import { legacyIsbn, normalizeIsbn } from "./isbn";
import { cached, cacheKey, remember } from "./search-cache";
import { fetchText, SourceError } from "./search-http";

const source = "BNE" as const;
const endpoint = "https://catalogo.bne.es/view/sru/34BNE_INST";

function cql(value: string) { return value.replace(/\\/g, "\\\\").replace(/"/g, '\\"').replace(/\s+/g, " ").trim(); }

function decodeXml(value: string) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
}

function tag(block: string, name: string) {
  return [...block.matchAll(new RegExp(`<(?:dc:)?${name}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/(?:dc:)?${name}>`, "gi"))]
    .map((match) => decodeXml(match[1])).filter(Boolean);
}

function language(value?: string) {
  if (!value) return;
  if (/^(spa|es)$/i.test(value)) return "es";
  if (/^(cat|ca)$/i.test(value)) return "ca";
  if (/^(eng|en)$/i.test(value)) return "en";
  return value.slice(0, 60);
}

function year(values: string[]) {
  for (const value of values) {
    const found = value.match(/\b(1[5-9]\d{2}|20\d{2})\b/);
    if (found) return Number(found[1]);
  }
}

export async function searchBne(query: SearchQuery, signal?: AbortSignal): Promise<CompletionEdition[]> {
  const isbn = query.isbn ? normalizeIsbn(query.isbn) : undefined;
  const alternate = isbn ? legacyIsbn(isbn) : undefined;
  const title = cql(query.title);
  const author = cql(query.author);
  const expression = isbn
    ? `alma.isbn="${isbn}"${alternate ? ` or alma.isbn="${alternate}"` : ""}`
    : query.titleOnly ? `alma.title="${title}"`
      : `alma.title="${title}" and alma.creator="${author}"`;
  const url = new URL(endpoint);
  url.search = new URLSearchParams({ operation: "searchRetrieve", version: "1.2", query: expression, recordSchema: "dc", maximumRecords: "5" }).toString();
  const key = cacheKey("bne", expression);
  const hit = cached<CompletionEdition[]>(key);
  if (hit) return hit;

  const xml = await fetchText(url, source, { headers: { "User-Agent": "Infinity-Chapter catalog lookup", Accept: "application/xml" } },
    { signal, retries: 1, timeout: 8000 });
  if (!xml.includes("<searchRetrieveResponse")) throw new SourceError(source, "BNE devolvió una respuesta inesperada.");
  const records = [...xml.matchAll(/<record>[\s\S]*?<\/record>/gi)].slice(0, 5).flatMap(([record]): CompletionEdition[] => {
    const data = /<recordData>([\s\S]*?)<\/recordData>/i.exec(record)?.[1] ?? record;
    const rawTitle = tag(data, "title")[0];
    const titleValue = rawTitle.replace(/\s*\[[^\]]+\]/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
    if (!titleValue) return [];
    const id = /<recordIdentifier>([^<]+)<\/recordIdentifier>/i.exec(record)?.[1]?.trim();
    if (!id) return [];
    const authors = tag(data, "contributor").join(", ").slice(0, 100);
    const isbns = tag(data, "identifier").map((value) => normalizeIsbn(value)).filter((value): value is string => !!value);
    const synopsis = tag(data, "description").join(" ").slice(0, 2500).trimEnd() || undefined;
    const lang = language(tag(data, "language")[0]);
    const core = stripTitleExtras(titleValue);
    return [{ id: `bne:${id}`, source, url: url.href, title: titleValue, author: authors, isbn: isbn ?? isbns[0],
      alternateTitles: core && core !== titleValue ? [core] : [],
      publisher: tag(data, "publisher")[0]?.slice(0, 200), publicationYear: year(tag(data, "date")), language: lang,
      synopsis: synopsis && /^(spa|es|cat|ca)$/i.test(lang ?? "") ? synopsis : undefined,
      synopsisLanguage: synopsis ? lang : undefined,
      fieldSources: {
        ...(tag(data, "publisher")[0] ? { publisher: source } : {}),
        ...(synopsis ? { synopsis: source } : {}),
        ...(lang ? { language: source } : {}),
      },
      strategy: query.strategy, titleOnly: query.titleOnly,
    }];
  });
  remember(key, records);
  return records;
}
