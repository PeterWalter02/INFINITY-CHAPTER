# Script para completar portadas faltantes en Supabase

- Fecha: 2026-12-19
- Fase: 7 — Ampliación de Administración
- Rama: `feature/completar-libros-automaticamente`

## Desde el panel de administración

1. Inicia sesión con una cuenta administradora y abre **`/admin` → Completar catálogo**.
2. Consulta los contadores de **libros totales**, **con portada** y **sin portada**.
3. En **Portadas que quieres añadir**, elige una cantidad entre 1 y el número de libros sin portada. Pulsa **Buscar portadas automáticamente**. La búsqueda continúa hasta guardar esa cantidad de portadas o revisar todos los libros pendientes. Si no quedan libros sin portada, el botón se desactiva.
4. Cada portada guardada aparece en **Portadas añadidas**, con su miniatura, título y autoría. Los contadores se actualizan durante el proceso y el resumen distingue entre portadas añadidas automáticamente y libros revisados. Mantén abierta la página y, si quieres interrumpir el lote, pulsa **Detener después del libro actual**.
5. Desde cada tarjeta de resultados, abre **Editar fondo**. Elige un **Color de la base** para verlo en la miniatura y pulsa **Guardar fondo** para aplicarlo al catálogo compartido. Puedes plegar el editor para descartar una selección sin guardar.
6. En **Revisar portadas pendientes** se indica el resultado de la última búsqueda para cada libro aún sin portada: sin coincidencias, ediciones con otro ISBN, ficha sin imagen, imagen descartada o fallo de consulta. Pulsa **Subir portada**, selecciona un JPG, PNG o WebP de hasta 5 MB y de al menos 200 × 200 píxeles, y pulsa **Guardar portada**. También puedes hacerlo antes de iniciar una búsqueda.

La subida manual reutiliza la validación del editor y el guardado protegido del completado de libros. El archivo se guarda en `book-covers` y solo se actualiza `cover_image` si el libro sigue sin portada. La subida manual actualiza los contadores del catálogo y la lista de portadas añadidas.

El [panel](../components/admin-cover-backfill.tsx) solicita un libro por vez a la [ruta de administración](../app/api/admin/cover-backfill/route.ts), que ejecuta la misma lógica que el script. La ruta verifica `can_edit_catalog()` y usa el token de la sesión para escribir bajo las políticas existentes de Supabase. El panel no necesita las credenciales de consola `SUPABASE_EDITOR_EMAIL` y `SUPABASE_EDITOR_PASSWORD` ni migraciones nuevas. La búsqueda de portadas es independiente del flujo de revisión de otros metadatos en la pestaña **Libros**.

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
- **Cumplimiento de RLS y `books_cover_path`:** Las imágenes se suben a `book-covers` en `<id-libro>/<uuid>.<ext>`. Antes de actualizar `books.cover_image` se verifica la URL pública. El `UPDATE` se limita al libro solicitado y solo se aplica mientras la columna siga siendo `NULL` o esté vacía.
- **Autenticación con cuenta autorizada:** En modo `--apply`, el script inicia sesión mediante Supabase Auth con una cuenta presente en `private.catalog_editors` y valida `can_edit_catalog()` antes de escribir, evitando el uso de `SUPABASE_SERVICE_ROLE_KEY`.

## Archivos relevantes

- [cover-backfill.ts](../data/cover-backfill.ts)
- [complete-covers.mjs](../scripts/complete-covers.mjs)
- [cover-backfill.test.mjs](../tests/cover-backfill.test.mjs)
- [.env.example](../.env.example)

## Cómo comprobar el funcionamiento del script de consola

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
- La prueba de integración de la ruta del panel simula Supabase y Open Library para verificar el rechazo de sesiones no autorizadas, el guardado con sesión de administrador y la protección de una portada añadida en paralelo.

## Limitaciones o tareas pendientes

- Queda pendiente configurar `SUPABASE_EDITOR_EMAIL` y `SUPABASE_EDITOR_PASSWORD` en `.env.local` y ejecutar `--dry-run` / `--apply` contra la base de datos real de Supabase.
- Los libros cuyas portadas no existan en Open Library o no cumplan los criterios de identidad/resolución/verticalidad quedan registrados como `[SIN PORTADA]` para revisión o subida manual desde `/admin`.
