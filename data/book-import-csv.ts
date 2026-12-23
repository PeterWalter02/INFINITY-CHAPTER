import { importFieldKeys, importFields, maxImportRows, normalizeImportLabel, type ImportField, type ImportPreview, type ImportRow } from "./book-import";

const aliases: Partial<Record<string, ImportField>> = {
  author: "author", autor: "author", autores: "author", title: "title", genre: "genre",
  additional_genres: "additionalGenres", publisher: "publisher", year: "publicationYear", publication_year: "publicationYear",
  ano: "publicationYear", "ano de publicacion": "publicationYear", pages: "pageCount", page_count: "pageCount",
  "numero de paginas": "pageCount", language: "language", synopsis: "synopsis", enlaces_lectura: "readingLinks",
  release_date: "releaseDate", "fecha para novedades": "releaseDate", subgenre: "subgenre",
  destacados: "featured", destacado: "featured", color: "tone",
};

function detectDelimiter(text: string) {
  const header = text.split("\n").find((line) => line.trim()) ?? "";
  const unquoted = header.replace(/"(?:[^"]|"")*"/g, "");
  return (unquoted.match(/;/g)?.length ?? 0) > (unquoted.match(/,/g)?.length ?? 0) ? ";" : ",";
}

export function parseBookCsv(source: string): ImportPreview {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  if (text.includes("\0")) throw new Error("El archivo no es un CSV de texto UTF-8.");
  const separator = detectDelimiter(text);
  const records: { line: number; cells: string[] }[] = [];
  let cells: string[] = [];
  let cell = "";
  let line = 1;
  let startLine = 1;
  let state: "text" | "quoted" | "closed" = "text";

  // Keep the start line of each record, including quoted cells that span multiple lines.
  for (let index = 0; index <= text.length; index++) {
    const char = text[index];
    if (state === "quoted") {
      if (char === undefined) throw new Error(`Comillas sin cerrar en la fila ${startLine}.`);
      if (char === '"' && text[index + 1] === '"') { cell += '"'; index++; }
      else if (char === '"') state = "closed";
      else { cell += char; if (char === "\n") line++; }
      continue;
    }
    if (char === separator || char === "\n" || char === undefined) {
      cells.push(cell.trim());
      cell = "";
      state = "text";
      if (char !== separator) {
        if (cells.some(Boolean)) records.push({ line: startLine, cells });
        if (records.length > maxImportRows + 1) throw new Error(`Importa como máximo ${maxImportRows} filas por archivo.`);
        cells = [];
        startLine = ++line;
      }
    } else if (state === "closed") {
      if (char !== " " && char !== "\t") throw new Error(`Revisa las comillas en la fila ${startLine}.`);
    } else if (char === '"') {
      if (cell.trim()) throw new Error(`Revisa las comillas en la fila ${startLine}.`);
      cell = "";
      state = "quoted";
    } else {
      cell += char;
    }
  }

  if (!records.length) throw new Error("El archivo está vacío.");
  const [header, ...data] = records;
  const ignoredColumns: string[] = [];
  const seen = new Set<ImportField>();
  const columns = header.cells.map((name) => {
    const label = normalizeImportLabel(name);
    const field = importFieldKeys.find((key) => importFields[key].header === label)
      ?? (Object.hasOwn(aliases, label) ? aliases[label] : undefined);
    if (!field) {
      if (name) ignoredColumns.push(name);
      return;
    }
    if (seen.has(field)) throw new Error(`La columna «${name}» está repetida.`);
    seen.add(field);
    return field;
  });
  const missing = (["title", "author", "genre"] as const).filter((field) => !seen.has(field));
  if (missing.length) throw new Error(`Faltan columnas obligatorias: ${missing.map((field) => importFields[field].header).join(", ")}.`);

  const rows = data.map(({ cells, line }): ImportRow => {
    if (cells.length > columns.length) throw new Error(`La fila ${line} tiene más columnas que la cabecera. Pon entre comillas los campos que contienen separadores.`);
    const values: ImportRow["values"] = {};
    columns.forEach((field, index) => {
      if (field && cells[index]) values[field] = cells[index];
    });
    return { line, values };
  });
  return { rows, ignoredColumns };
}
