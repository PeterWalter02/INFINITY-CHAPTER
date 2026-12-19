# Script para completar portadas faltantes en Supabase

- Fecha: 2026-12-19
- Fase: 7 — Ampliación de Administración
- Rama: `feature/completar-libros-automaticamente`

## Objetivo

Completar automáticamente el campo `cover_image` de los libros de `public.books` que aún no tienen portada (`NULL` o vacío), descargando únicamente portadas válidas y autorizadas desde Open Library, validando su formato y orientación vertical, subiéndolas al bucket `book-covers` y verificando su accesibilidad pública sin modificar ningún otro campo ni sobrescribir portadas existentes.

## Cambios realizados

- Se ha creado [cover-backfill.ts](../data/cover-backfill.ts) con la lógica de consulta, búsqueda, validación binaria de imágenes, subida a Supabase Storage y actualización segura de `books.cover_image`.
- Se ha creado el script CLI [complete-covers.mjs](../scripts/complete-covers.mjs) ejecutable con Node.js 22 y modos `--dry-run` (por defecto) y `--apply`, además de `--limit <n>` y `--book-id <uuid>`.
- Se ha actualizado [.env.example](../.env.example) añadiendo las variables `SUPABASE_EDITOR_EMAIL` y `SUPABASE_EDITOR_PASSWORD` (sin valores privados).
- Se han añadido pruebas unitarias y de flujo completo en [cover-backfill.test.mjs](../tests/cover-backfill.test.mjs).

## Decisiones técnicas y motivos

- **Reutilización y fuentes autorizadas:** Se reutilizan `searchOpenLibraryEditions`, `openLibraryCompletionDetails` y `searchGoogleBooks` de [open-library.ts](../data/open-library.ts) y [google-books.ts](../data/google-books.ts). Open Library es la única fuente para descargar portadas (usando `coverId` verificado en ediciones, nunca construyendo URLs `/b/isbn/...`), priorizando ediciones en español cuando el libro está en español o sin idioma distinto, y usando `-L.jpg?default=false` con respaldo a `-M.jpg?default=false`. Google Books actúa únicamente como respaldo opcional de metadatos bibliográficos (para localizar un ISBN verificado cuando falta en Open Library), sin descargar imágenes suyas ni raspar webs de editoriales.
- **Validación binaria real de imágenes:** Antes de subir cualquier portada, `inspectCoverImage` comprueba el `Content-Type` (`image/jpeg`, `image/png` o `image/webp`), un tamaño mínimo de 2048 bytes y máximo de 5 MB, las cabeceras reales JPEG/PNG/WebP, dimensiones mínimas (`>= 120x160 px`) y proporción vertical (`1.15 <= alto/ancho <= 2.2`).
- **Cumplimiento de RLS y `books_cover_path`:** Las imágenes se suben a `book-covers` en `<id-libro>/<uuid>.<ext>`, se comprueba la URL pública devuelta por Supabase Storage mediante `GET` antes de escribir en base de datos, y el `UPDATE` en `public.books` filtra `.eq("id", book.id).is("cover_image", null)` actualizando únicamente `cover_image`.
- **Autenticación con cuenta autorizada:** En modo `--apply`, el script inicia sesión mediante Supabase Auth con una cuenta presente en `private.catalog_editors` y valida `can_edit_catalog()` antes de escribir, evitando el uso de `SUPABASE_SERVICE_ROLE_KEY`.

## Archivos relevantes

- [cover-backfill.ts](../data/cover-backfill.ts)
- [complete-covers.mjs](../scripts/complete-covers.mjs)
- [cover-backfill.test.mjs](../tests/cover-backfill.test.mjs)
- [.env.example](../.env.example)

## Cómo comprobar el funcionamiento

1. Configura en `.env.local` las variables necesarias:
   - `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (ya existentes).
   - `SUPABASE_EDITOR_EMAIL` y `SUPABASE_EDITOR_PASSWORD` de una cuenta incluida en `private.catalog_editors` (obligatorias para `--apply`).
   - `OPEN_LIBRARY_CONTACT_EMAIL` (recomendada para identificar las peticiones a Open Library).
   - `GOOGLE_BOOKS_API_KEY` (opcional, si quieres respaldo bibliográfico para libros sin ISBN).
2. Ejecuta primero una simulación sin escrituras:
   `node scripts/complete-covers.mjs --dry-run`
3. Para aplicar los cambios en Supabase Storage y `public.books`:
   `node scripts/complete-covers.mjs --apply`
   (Puedes añadir `--limit 5` para probar primero con un lote pequeño.)

## Pruebas realizadas y resultados

- `node --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-transform-types --test tests/cover-backfill.test.mjs`: 5 de 5 pruebas correctas (validación binaria de JPEG/PNG/WebP y descarte de marcadores/no verticales, coincidencia de título/autor/ISBN, descarga con redirecciones y fallback `-L` -> `-M`, priorización de ediciones en español con respaldo de ISBN en Google Books, y ejecución completa `--dry-run` / `--apply` con Supabase simulado).
- `node scripts/complete-covers.mjs --help`: salida de ayuda correcta.
- `npm run lint`, `npm run typecheck` y `npm run build`: correctos sin errores.

## Limitaciones o tareas pendientes

- Queda pendiente configurar `SUPABASE_EDITOR_EMAIL` y `SUPABASE_EDITOR_PASSWORD` en `.env.local` y ejecutar `--dry-run` / `--apply` contra la base de datos real de Supabase.
- Los libros cuyas portadas no existan en Open Library o no cumplan los criterios de identidad/resolución/verticalidad quedan registrados como `[SIN PORTADA]` para revisión o subida manual desde `/admin`.
