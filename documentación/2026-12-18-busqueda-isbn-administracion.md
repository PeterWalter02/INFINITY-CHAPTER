# Añadir libros desde Open Library

- Fecha: 2026-12-18
- Fase: 5 (administración del catálogo)
- Rama: `fix/fichas-fondo-iconos`

## Objetivo

Incorporar libros a partir de un ISBN o una búsqueda por título y autoría, con revisión manual antes de guardar y detección de duplicados por ISBN.

## Cambios realizados

- La pestaña «Libros» muestra «Añadir por ISBN o título» encima de la estantería. Las tarjetas del catálogo incorporan el género, además de portada, título y autoría.
- «Usar estos datos» abre una ficha nueva con lo disponible en Open Library. La ficha permite corregir el ISBN, la editorial, el año, las páginas y el idioma y exige elegir un género. No escribe hasta pulsar «Guardar libro». «Nuevo libro» sigue disponible si no hay resultados o falla la consulta.
- «Editar libro» en la ficha pública conserva el enlace `/admin?libro=…` y se muestra solo si `can_edit_catalog()` autoriza a la cuenta.
- Si el ISBN ya existe, el panel ofrece «Editar libro existente» y protege el borrador con el aviso habitual antes de cambiar de ficha.

## Decisiones técnicas y motivos

- Las rutas de Next.js verifican el permiso de administración con el token de sesión, sin clave de servicio ni acceso nuevo en Supabase. Open Library se consulta con un máximo de ocho resultados y caché de una hora. En producción, se puede identificar la aplicación con `OPEN_LIBRARY_CONTACT_EMAIL` (opcional, solo en el servidor).
- La búsqueda separa los datos de obra y edición: fecha, editorial e ISBN corresponden a la edición cuando está identificada. La selección añade el detalle disponible; los campos que falten se dejan en blanco. La sinopsis importada se limita a los 2500 caracteres que admite el catálogo.
- El ISBN se valida con dígito de control en la aplicación, se limpia de guiones y espacios y se guarda como ISBN-13. El ISBN-10 y su equivalente ISBN-13 usan la misma clave. Antes de guardar se consulta esa clave excluyendo el libro editado; el índice único protege también las escrituras simultáneas. Los ISBN desconocidos quedan en `NULL` y no se rellenan por coincidencia de título.
- La portada se previsualiza desde Open Library y, al guardar, se descarga a través de Next.js y se sube a `book-covers` con el mismo flujo de las imágenes manuales. Se admiten JPG, PNG y WebP hasta 5 MB. Si la copia falla, la ficha se conserva y permite reintentar, cambiar la imagen o quitarla. Revisa que la portada y la sinopsis elegidas se puedan publicar en el catálogo.

## Archivos relevantes

- `components/book-admin.tsx`, `components/admin-book-lookup.tsx`, `components/edit-book-link.tsx` y `app/admin/admin.css`: buscador, revisión, estantería y edición.
- `app/api/admin/book-lookup/route.ts`, `app/api/admin/book-cover/route.ts`, `data/admin-request.ts`, `data/open-library.ts`, `data/book-lookup.ts` y `data/book-cover-files.ts`: consulta y copia de portadas.
- `data/catalog.ts`, `data/isbn.ts`, `data/supabase-catalog.ts` y `components/catalog-provider.tsx`: modelo, validación y guardado.
- `supabase/migrations/2026121902_book_metadata_isbn.sql`, `supabase/tests/catalog_permissions.sql` y `.env.example`.

## Migración en Supabase

Si Supabase ya tiene `2026121901_admin_genres.sql`, ejecuta únicamente [`2026121902_book_metadata_isbn.sql`](../supabase/migrations/2026121902_book_metadata_isbn.sql) en el SQL Editor **antes** de usar o desplegar esta versión. Añade columnas opcionales e índice sin cambiar los datos existentes. No vuelvas a ejecutar migraciones ya aplicadas.

Para un proyecto nuevo, ejecuta las migraciones en este orden:

1. `20261215_create_books.sql`
2. `20261216_share_catalog.sql`
3. `2026121601_expand_cover_palette.sql`
4. `2026121602_catalog_delete_and_sage.sql`
5. `2026121701_book_details.sql`
6. `2026121702_fix_book_links.sql`
7. `2026121901_admin_genres.sql`
8. `2026121902_book_metadata_isbn.sql`

## Cómo comprobar el funcionamiento

1. Tras migrar un proyecto de desarrollo, ejecuta `npm run dev`, abre `/admin` e inicia sesión con una cuenta autorizada.
2. Pulsa «Nuevo libro», pon un título y una autoría de prueba y guarda. Edita el título desde la estantería, guarda de nuevo y comprueba que sigue siendo el mismo libro. Puedes probar también sinopsis, puntuación, enlaces y una portada manual.
3. En «Añadir por ISBN o título», busca `0-261-10221-4`. Elige el resultado, revisa los campos y la portada, selecciona «Fantasía» y guarda. Abre la ficha pública y comprueba que la portada se sirve desde `book-covers`.
4. Intenta añadir la misma edición con `978-0-261-10221-7`. Comprueba que aparece «Editar libro existente» y el catálogo no gana un registro. Abre esa ficha, conserva el ISBN y guarda una corrección.
5. Busca `The Hobbit` con autoría `Tolkien`, elige un resultado entre los disponibles y comprueba que el formulario se rellena pero no guarda por sí solo. Busca un título inexistente y verifica que «Nuevo libro» sigue disponible.
6. En la ficha pública, pulsa «Editar libro» como administradora y comprueba que abre el mismo registro. Abre la ficha con una cuenta lectora y comprueba que el enlace no aparece. Borra los libros de prueba al terminar.

## Pruebas realizadas y resultados

- Chrome con Open Library real y Supabase simulado: alta manual, guardado por ISBN-10, selección entre varios resultados por título y autoría, copia de portada, detección del ISBN-13 equivalente y edición del registro existente. También se verificaron el enlace público según permisos, el acceso denegado a la ruta de búsqueda para lectores, la creación manual tras un fallo simulado de la fuente y el diseño a 320 px.
- PostgreSQL 16 local: migraciones y prueba `catalog_permissions.sql` correctas. Se conservaron los diez libros sembrados antes del cambio; la prueba verificó ISBN único, varios libros sin ISBN y permisos de lectura y escritura.
- `npm run lint`, `npm run typecheck` y `npm run build` correctos.

## Limitaciones o tareas pendientes

La calidad y disponibilidad de los campos depende de Open Library. No se modificó el proyecto remoto de Supabase; falta aplicar allí la migración antes de usar esta versión.
