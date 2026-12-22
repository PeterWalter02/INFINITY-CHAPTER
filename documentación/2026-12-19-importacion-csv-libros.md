# Importación de libros desde CSV

- Fecha: 2026-12-19
- Fase: 7 (ampliación de Administración)
- Rama: `feature/importacion-libros`

## Objetivo

Añadir varios libros al catálogo desde una hoja de cálculo, con revisión de los datos antes de guardar.

## Cambios realizados

- En `/admin` → «Libros» → «Importar libros desde CSV» hay una plantilla descargable y un selector de archivos. Se admiten CSV UTF-8 con coma o punto y coma, incluida la exportación de Excel. El límite es de 100 filas y 512 KB por archivo.
- Las columnas `titulo`, `autoria` y `genero` (o `title`, `author` y `genre`) son obligatorias. Se pueden incluir `generos_adicionales`, `isbn`, `editorial`/`publisher`, `anio`/`publication_year`, `paginas`/`page_count`, `idioma`/`language`, `sinopsis`/`synopsis`, `cover_image`, `rating`, `rating_source_url`, `reading_links`, `tone` y `featured`. La vista previa muestra las columnas sin un campo de importación, las incidencias por fila y los campos corregibles. Cada género admite el nombre o el identificador de un género existente.
- `cover_image` admite una URL HTTPS directa a una imagen JPG, PNG o WebP de hasta 5 MB o una ruta existente en el almacén de portadas del mismo proyecto. Al confirmar, la imagen se copia con su nueva ruta en `book-covers`. `rating` admite valores del 1 al 5 con hasta dos decimales (`4,25` o `4.25`), y `rating_source_url` admite un enlace HTTPS a la fuente aunque no se indique puntuación.
- `reading_links` admite un objeto JSON con claves `goodreads`, `fnac`, `casa_del_libro`, `amazon` o `kindle`. Cada valor debe ser una URL válida de su plataforma. Es independiente de `rating_source_url`. `tone` admite los nombres o identificadores de los colores del panel y `featured` acepta, entre otros, `sí`/`no`, `true`/`false` o `1`/`0`.
- La vista previa no guarda nada. Al confirmar, solo se añaden las filas válidas. Las que no se guarden conservan sus datos y muestran el motivo; las ya guardadas quedan marcadas y se pueden abrir en el editor normal.

## Decisiones técnicas y motivos

- Next.js lee y valida la estructura del archivo después de comprobar el permiso de administración. El archivo no se almacena. Se reutilizan las escrituras y permisos de Supabase del editor existente; no hace falta una nueva migración si el proyecto ya tiene `2026121902_book_metadata_isbn.sql`.
- Se detectan duplicados dentro del archivo y contra el catálogo, primero por ISBN normalizado. Si falta ISBN en una de las dos fichas, se compara título y autoría sin distinguir mayúsculas ni tildes. Las ediciones con ISBN distintos se pueden importar por separado. El índice de Supabase impide duplicados por ISBN aunque haya escrituras simultáneas; la comparación por título y autoría usa una consulta al catálogo antes de guardar y no constituye una restricción de la base de datos.
- La escritura se realiza por fila para poder señalar fallos parciales y reintentar sin repetir las filas ya guardadas. Si falta `tone`, se usa el color por defecto del género. Los identificadores y las fechas de creación, como `id`, `editorial_key` y `created_at`, se gestionan fuera de la importación. Volver a importar un libro ya guardado no lo sobrescribe.

## Archivos relevantes

- `components/admin-book-import.tsx`, `components/book-admin.tsx` y `app/admin/admin.css`: selector, vista previa, corrección y confirmación.
- `app/api/admin/book-import/route.ts` y `data/admin-request.ts`: recepción del archivo y comprobación de permisos.
- `data/book-import.ts` y `data/book-import-csv.ts`: columnas, validación de filas, detección de duplicados y lector CSV. `data/book-cover-files.ts` descarga y valida las portadas.

## Cómo comprobar el funcionamiento

1. Ejecuta `npm run dev`, abre `/admin` e inicia sesión como administradora. Despliega «Importar libros desde CSV» y descarga la plantilla.
2. Añade filas de prueba y guarda como «CSV UTF-8». En Excel, configura la columna ISBN como texto antes de rellenarla para conservar los ceros iniciales.
3. Selecciona el archivo. Prueba un género inexistente y un ISBN repetido. Comprueba que se muestran las incidencias, que la fila con género erróneo se puede corregir y que no se han añadido libros al catálogo todavía.
4. Pulsa «Importar N libros» y confirma. Comprueba el resultado de cada fila y abre una ficha desde «Editar libro guardado». Si vuelves a subir el mismo CSV, los registros ya añadidos deben aparecer como duplicados.
5. Prueba una fila con una URL directa de portada, `4,25` en `rating` y un enlace de Goodreads en `rating_source_url`. Si la portada no se puede descargar, corrige la URL o deja ese campo vacío y reintenta.
6. Para probar los encabezados de exportación, importa este CSV de ejemplo. Las comillas dobles dentro de la celda JSON se escapan duplicándolas.

   ```csv
   title;author;genre;publication_year;page_count;reading_links;tone;featured
   Libro de prueba;Autoría de prueba;fantasia;2024;320;"{""goodreads"":""https://www.goodreads.com/book/show/123""}";sage;false
   ```

## Pruebas realizadas y resultados

- `npm run lint`, `npm run typecheck` y `npm run build` correctos.
- Chrome con Supabase simulado: plantilla descargable, vista previa en móvil, archivo vacío, CSV mal formado, límites y permisos, separadores y celdas entre comillas, corrección de filas, cancelación sin escrituras, duplicados, fallo parcial, reintento y apertura de un libro importado.
- Chrome con Supabase simulado: descarga de una portada de Goodreads y copia al almacenamiento, puntuaciones con coma y punto, enlace sin puntuación y corrección de una fila cuya URL no devolvía una imagen.

## Limitaciones o tareas pendientes

La importación directa de `.xlsx` queda pendiente de aprobar una biblioteca lectora. Esta versión admite los CSV exportados desde Excel.
