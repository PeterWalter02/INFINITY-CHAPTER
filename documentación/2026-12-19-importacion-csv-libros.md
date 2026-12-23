# Importación de libros desde CSV

- Fecha: 2026-12-19 (actualizado el 2026-12-23)
- Fase: 7 (ampliación de Administración)
- Rama: `feature/importacion-libros`, ampliación continuada en `feature/ajuste-tipografia`

## Objetivo

Añadir varios libros al catálogo desde una hoja de cálculo y completar los que ya existen, con revisión de los datos antes de guardar.

## Cambios realizados

- En `/admin` → «Libros» → «Importar libros desde CSV» hay una plantilla descargable y un selector de archivos. Se admiten CSV UTF-8 con coma o punto y coma, incluida la exportación de Excel. El límite es de 100 filas y 512 KB por archivo.
- Las columnas `titulo`, `autoria` y `genero` (o `title`, `author` y `genre`) son obligatorias. Se pueden incluir `generos_adicionales`, `isbn`, `editorial`/`publisher`, `anio`/`publication_year`, `paginas`/`page_count`, `idioma`/`language`, `sinopsis`/`synopsis`, `cover_image`, `rating`, `rating_source_url`, `reading_links`, `tone` y `featured`. La vista previa muestra las columnas sin un campo de importación, las incidencias por fila y los campos corregibles. Cada género admite el nombre o el identificador de un género existente.
- `fecha_novedad` (o `release_date`) incluye el libro en **Novedades** a partir de la fecha indicada. Admite `AAAA-MM-DD` o `DD/MM/AAAA`. `subgenero` (o `subgenre`) es texto opcional de hasta 60 caracteres. Al completar un libro existente, ambos campos se rellenan solo si estaban vacíos. Los CSV sin `fecha_novedad` no añaden el libro a Novedades ni cambian su fecha actual. Estos campos usan la [migración existente de Novedades](../supabase/migrations/2026122301_editorial_releases.sql).
- `cover_image` admite una URL HTTPS directa a una imagen JPG, PNG o WebP de hasta 5 MB o una ruta existente en el almacén de portadas del mismo proyecto. Al confirmar, la imagen se copia con su nueva ruta en `book-covers`. `rating` admite valores del 1 al 5 con hasta dos decimales (`4,25` o `4.25`), y `rating_source_url` admite un enlace HTTPS a la fuente aunque no se indique puntuación.
- `reading_links` admite un objeto JSON con claves `goodreads`, `fnac`, `casa_del_libro`, `amazon` o `kindle`. Cada valor debe ser una URL válida de su plataforma. Es independiente de `rating_source_url`. `tone` admite los nombres o identificadores de los colores del panel y `featured` acepta, entre otros, `sí`/`no`, `true`/`false` o `1`/`0`.
- La vista previa no guarda nada y distingue tres estados por fila: «Lista» (libro nuevo), «Actualizar» (coincide con un libro del catálogo) y «Revisar» (duplicados dentro del CSV o incidencias). El resumen y el botón indican por separado cuántas filas se añaden y cuántas se completan. Las filas con incidencias conservan sus datos y se pueden corregir; las ya guardadas quedan marcadas y se pueden abrir en el editor normal.
- Una fila «Actualizar» solo rellena los campos que estén vacíos en el catálogo (`isbn`, `editorial`, `anio`, `paginas`, `idioma`, `sinopsis`, `cover_image`, `rating`, `rating_source_url`), añade los `generos_adicionales` que falten sin quitar el género principal ni duplicar los existentes, y fusiona `reading_links` conservando los enlaces ya presentes. Nunca borra ni sobrescribe un valor válido existente, ni cambia el título, la autoría, el género principal, el color ni `featured`.

## Decisiones técnicas y motivos

- Next.js lee y valida la estructura del archivo después de comprobar el permiso de administración. El archivo no se almacena. Se reutilizan las escrituras y permisos de Supabase del editor existente; no hace falta una nueva migración si el proyecto ya tiene `2026121902_book_metadata_isbn.sql` y `2026122001_book_genres_rainbow.sql`.
- La coincidencia con libros existentes se calcula por título y autoría normalizados (`normalizeImportLabel`: sin distinguir mayúsculas, acentos ni espacios extra). Si hay varios libros del catálogo con la misma identidad, o dos filas del CSV apuntan al mismo libro, la fila pasa a «Revisar». Un ISBN que pertenezca a otro libro o a otra fila también bloquea la actualización para no crear conflictos con la restricción única.
- Las ediciones nuevas con ISBN distintos siguen pudiéndose importar por separado. El índice de Supabase impide duplicados por ISBN aunque haya escrituras simultáneas; la comparación por título y autoría usa una consulta al catálogo antes de guardar y no constituye una restricción de la base de datos.
- La escritura se realiza por fila para poder señalar fallos parciales y reintentar sin repetir las filas ya guardadas. Si falta `tone`, se usa el color por defecto del género. Los identificadores y las fechas de creación, como `id`, `editorial_key` y `created_at`, se gestionan fuera de la importación.
- Para las filas «Actualizar» se usa `persistImportUpdate` en lugar del guardado completo: relee la fila, comprueba que sigue sin cambios desde la vista previa, envía un `PATCH` solo con las columnas vacías y con guardas sobre los valores originales, sube la portada únicamente si el libro no tiene ninguna, y añade con `upsert` (`ignoreDuplicates`) las asociaciones de `book_genres` que falten sin borrar ninguna. Así no se puede perder una edición manual concurrente ni deshacer géneros existentes.

## Archivos relevantes

- `components/admin-book-import.tsx`, `components/book-admin.tsx` y `app/admin/admin.css`: selector, vista previa con estados «Lista»/«Actualizar»/«Revisar», corrección y confirmación.
- `app/api/admin/book-import/route.ts` y `data/admin-request.ts`: recepción del archivo y comprobación de permisos.
- `data/book-import.ts` y `data/book-import-csv.ts`: columnas, validación de filas, normalización, cálculo de actualizaciones parciales y lector CSV. `data/book-cover-files.ts` descarga y valida las portadas.
- `data/supabase-catalog.ts`: `persistImportUpdate` para el guardado parcial con guardas y adición no destructiva de géneros.
- `tests/book-import.test.mjs`: pruebas de coincidencia normalizada, relleno sin sobrescritura, fusión de géneros y enlaces, estados y escrituras con guardas.

## Cómo comprobar el funcionamiento

1. Ejecuta `npm run dev`, abre `/admin` e inicia sesión como administradora. Despliega «Importar libros desde CSV» y descarga la plantilla.
2. Añade filas de prueba y guarda como «CSV UTF-8». En Excel, configura la columna ISBN como texto antes de rellenarla para conservar los ceros iniciales.
3. Selecciona el archivo. Prueba un género inexistente y un ISBN repetido. Comprueba que se muestran las incidencias, que la fila con género erróneo se puede corregir y que no se han añadido libros al catálogo todavía.
4. Pulsa el botón («Importar N libros», «Completar N libros» o ambos) y confirma. Comprueba el resultado de cada fila y abre una ficha desde «Editar libro guardado». Si vuelves a subir el mismo CSV, los registros ya completados deben aparecer como duplicados.
5. Prueba una fila con una URL directa de portada, `4,25` en `rating` y un enlace de Goodreads en `rating_source_url`. Si la portada no se puede descargar, corrige la URL o deja ese campo vacío y reintenta.
6. Para probar los encabezados de exportación, importa este CSV de ejemplo. Las comillas dobles dentro de la celda JSON se escapan duplicándolas.

   ```csv
   title;author;genre;publication_year;page_count;reading_links;tone;featured
   Libro de prueba;Autoría de prueba;fantasia;2024;320;"{""goodreads"":""https://www.goodreads.com/book/show/123""}";sage;false
   ```
7. Para probar la actualización, sube un CSV con una fila cuyo título y autoría coincidan con un libro existente salvo por mayúsculas, tildes o espacios, y con campos vacíos en esa ficha. Debe aparecer como «Actualizar»; al confirmar, comprueba que solo se rellenan los campos vacíos, que se conservan los valores previos y que los géneros y enlaces nuevos se añaden sin borrar los antiguos.
8. Para probar Novedades, carga el siguiente ejemplo y comprueba la fecha en la vista previa y en `/novedades` después de importar:

   ```csv
   titulo;autoria;genero;fecha_novedad;subgenero
   Libro de prueba;Autoría de prueba;Fantasía;2026-12-23;Fantasía épica
   ```

## Pruebas realizadas y resultados

- `npm run lint`, `npm run typecheck`, `npm run build` y `node --test tests/*.test.mjs` (31 pruebas) correctos tras la ampliación.
- Chrome con Supabase simulado: plantilla descargable, vista previa en móvil, archivo vacío, CSV mal formado, límites y permisos, separadores y celdas entre comillas, corrección de filas, cancelación sin escrituras, duplicados, fallo parcial, reintento y apertura de un libro importado.
- Chrome con Supabase simulado: descarga de una portada de Goodreads y copia al almacenamiento, puntuaciones con coma y punto, enlace sin puntuación y corrección de una fila cuya URL no devolvía una imagen.

## Limitaciones o tareas pendientes

La importación directa de `.xlsx` queda pendiente de aprobar una biblioteca lectora. Esta versión admite los CSV exportados desde Excel.
