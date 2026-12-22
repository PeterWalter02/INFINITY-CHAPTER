# Completar libros automáticamente

- Fecha: 2026-12-19
- Fase: 7 — Ampliación de Administración
- Rama: `feature/completar-libros-automaticamente`, basada en `feature/importacion-libros`

## Objetivo

Completar un catálogo ya importado con una vista previa corregible y un guardado por lotes que conserve los datos editoriales existentes.

## Cambios realizados

- En **Administración → Libros → Completar libros automáticamente** se muestra el total de fichas incompletas. Hay una casilla para marcar o desmarcar todo el catálogo y otra para hacerlo en la vista previa. Se pueden seleccionar solo los incompletos, las fichas visibles tras filtrar o libros concretos. Los filtros incluyen portada, sinopsis, puntuación y enlaces faltantes.
- **Cantidad de libros → Seleccionar cantidad** marca los primeros libros de la lista filtrada, en el orden en que aparecen. La cantidad debe ser un entero entre 1 y el número de libros visibles. Las casillas permiten ajustar la selección antes de buscar.
- El filtro **Sin páginas** muestra los libros sin ese dato y prepara un lote que solo permite rellenar las páginas. Puedes aceptar el número propuesto para una edición o introducirlo manualmente. Open Library aporta la paginación de las ediciones; no se copia de otra edición del mismo título.
- La consulta propone campos bibliográficos, portada, puntuación con fuente y enlaces cuando están disponibles. Si falta algún dato, se guardan los cambios disponibles. Las filas con una edición dudosa o campos no válidos quedan pendientes de revisión sin bloquear las demás. La vista previa muestra los avisos y permite elegir una edición, usar solo los datos manuales y enlaces, o excluir la fila.
- Al confirmar, cada ficha se actualiza por separado. Un fallo de portada deja intacta la anterior y permite guardar los demás datos del libro. El resumen distingue las fichas incompletas sin datos nuevos de las que ya estaban completas y no cambiaron. Si ninguna propuesta contiene cambios, la vista previa lo indica y permite introducir datos sin confirmar un lote vacío. El listado de pendientes se descarga como CSV.
- La ficha pública muestra Goodreads en **Dónde leer**, incluidos los enlaces históricos guardados como fuente de puntuación. La puntuación y su fuente siguen siendo opcionales.

## Decisiones técnicas y motivos

- Open Library se consulta primero: ISBN normalizado y verificado en la edición si existe; si no, título y autoría. La lista de candidatos prioriza las coincidencias de identidad y las ediciones en castellano o catalán. La búsqueda se hace bajo demanda, con caché y consultas espaciadas, respetando los avisos de límite del servicio. No sustituye una descarga oficial de datos para procesar catálogos muy grandes.
- Google Books es un respaldo opcional de metadatos bibliográficos (editorial, fecha, páginas e idioma). Para imágenes y sinopsis se usa Open Library, y en la vista previa se enlaza la fuente para contrastar la edición y revisar los derechos de uso antes de publicar material de terceros.
- Se utiliza el identificador de Goodreads únicamente cuando el registro de la edición en Open Library proporciona un identificador inequívoco; no se consulta ni se extrae HTML automático de Goodreads. Las puntuaciones automáticas proceden del agregado público de Open Library, con su enlace como fuente y solo si hay votos. Si la ficha asociada al ISBN no tiene votos, se comprueba la ficha principal de la misma obra, identificada por título, autoría y número de ediciones sin empate. Solo se toma la puntuación de esa ficha; los demás datos siguen siendo los de la edición. Si el campo de fuente contenía un enlace de Goodreads sin puntuación, se conserva en «Dónde leer» al guardar una puntuación con su fuente verificada. Cuando no hay votos, se puede introducir una puntuación y su fuente manualmente.
- Casa del Libro, Fnac y Amazon usan enlaces HTTPS a sus buscadores, por ISBN o por título y autoría. La vista previa permite abrir y comprobar el destino, o sustituirlo por un enlace de producto comprobado de la misma tienda.
- Se reutilizan `books`, `reading_links`, el bucket `book-covers`, la validación JPG/PNG/WebP (5 MB y decodificación en navegador) y `can_edit_catalog`. La consulta se autoriza en el servidor; las escrituras usan la sesión del administrador y las políticas RLS existentes. La escritura cambia solo las columnas propuestas y verifica los valores originales para no pisar una edición concurrente. La herramienta solo actualiza libros existentes y nunca borra datos al dejar una propuesta en blanco.

## Archivos relevantes

- `components/admin-book-completion.tsx`, `components/book-admin.tsx`, `components/catalog-provider.tsx` y `app/admin/admin.css`: selección, vista previa, progreso, resumen y refresco del catálogo.
- `app/api/admin/book-completion/route.ts`, `data/open-library.ts`, `data/google-books.ts` y `data/book-completion.ts`: consulta autorizada, selección de ediciones, propuestas y ejecución del lote.
- `data/book-lookup.ts`, `data/supabase-catalog.ts` y `data/catalog.ts`: reutilización de portadas, escrituras parciales y enlaces.
- `app/libros/[id]/page.tsx`: Goodreads y fuente de la puntuación en la ficha pública.
- `supabase/migrations/2026121904_book_goodreads_links.sql` y `supabase/tests/catalog_permissions.sql`: validación de Goodreads en `reading_links` sin cambiar las tablas ni las políticas.
- `.env.example` y `tests/book-completion.test.mjs`: configuración y pruebas automatizadas.

## Cómo comprobar el funcionamiento

1. Abre el proyecto **de desarrollo** en el panel de Supabase. Si es un proyecto nuevo, aplica primero las migraciones existentes del catálogo, incluidos `2026121702_fix_book_links.sql` y `2026121902_book_metadata_isbn.sql`.
2. En **SQL Editor → New query**, pega el contenido completo de `supabase/migrations/2026121904_book_goodreads_links.sql`, pulsa **Run** y comprueba que termine sin errores. La migración no modifica registros existentes. Si el proyecto gestiona sus migraciones con la CLI, aplícala con ese flujo habitual en lugar de ejecutarla también por el editor.
3. En el directorio de trabajo de esta rama, configura `.env.local` con `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` del proyecto de desarrollo. Open Library no necesita clave; se recomienda configurar el contacto existente `OPEN_LIBRARY_CONTACT_EMAIL` para consultas regulares. Para habilitar Google Books, activa **Books API** en Google Cloud, crea una clave restringida a esa API y añade `GOOGLE_BOOKS_API_KEY` a `.env.local` (sin el prefijo `NEXT_PUBLIC_`). Reinicia Next.js al cambiar las variables.
4. Ejecuta `npm run dev`, abre `/admin` con una cuenta autorizada y expande **Completar libros automáticamente** en **Libros**.
5. Si quieres un lote de tamaño concreto, aplica los filtros, indica la **Cantidad de libros** y pulsa **Seleccionar cantidad**. Comprueba el contador, ajusta las casillas si lo necesitas y pulsa **Buscar información**. Abre cada fila que quieras revisar. Elige la edición si hay dudas, abre los enlaces propuestos, corrige los campos o desmarca la fila. Borra un valor propuesto para omitirlo; activa **Permitir reemplazar campos que ya tienen datos en este lote** antes de buscar si quieres proponer sustituciones.
6. Marca **Incluir todos los libros de la vista previa** y pulsa **Confirmar y aplicar a N libros**. Prueba con un lote que incluya una ficha sin resultados y otra con una edición dudosa: las fichas listas se procesan y la edición dudosa queda editable para una confirmación posterior. Revisa el resumen y abre la ficha pública para comprobar los cambios. Descarga el CSV de pendientes para continuar más tarde.

## Pruebas realizadas y resultados

- `npm run lint`, `npm run typecheck` y `npm run build`: correctos.
- `node --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-transform-types --test tests/book-completion.test.mjs`: siete pruebas correctas. Cubren permisos y búsqueda, conservación de datos y enlaces, casos sin propuestas o con errores, actualización selectiva y recuperación de la puntuación de la obra principal manteniendo los datos de la edición.
- Chrome con servicios simulados: login, acceso administrador/lector, vista previa sin escrituras, exclusión, validación y subida de una portada de prueba, actualización en bloque, ancho móvil y ficha pública con los cuatro enlaces.
- Chrome con servicios simulados: casillas de selección total y parcial, guardado de un lote con resultados faltantes y confirmación posterior de una edición que había quedado pendiente.
- Chrome con servicios simulados: selección por cantidad con un filtro activo, validación de cantidades fuera de rango y búsqueda limitada a los libros seleccionados.
- Chrome con servicios simulados: aviso y botón deshabilitado cuando no hay propuestas, guardado de una puntuación nueva y conservación del enlace histórico de Goodreads. Consulta real de solo lectura a Open Library: para el ISBN `9788426137784` (*Doña Perfecta*) se encontró la puntuación de la ficha principal aunque la ficha asociada a la edición no tuviera votos.
- Consultas públicas: Open Library devolvió una edición por ISBN y su identificador de Goodreads. Se abrió una ficha HTTPS de Goodreads y el buscador HTTPS de Casa del Libro. Amazon devolvió resultados en una comprobación y HTTP 503 en otra; Fnac devolvió HTTP 403 a la consulta automatizada, por lo que queda por confirmar en un navegador de usuario.

## Limitaciones o tareas pendientes

- Aplicar la migración en Supabase de desarrollo y probar un lote con datos reales. La prueba SQL de permisos quedó preparada, pero no se ha ejecutado contra PostgreSQL en este entorno. Google Books requiere una clave propia para comprobarlo en vivo.
- Las tiendas pueden devolver resultados distintos según disponibilidad o ubicación, o bloquear comprobaciones automatizadas. La vista previa permite abrir cada enlace para revisarlo.
