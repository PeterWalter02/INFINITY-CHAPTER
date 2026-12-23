# Novedades editoriales

- Fecha: 23 de diciembre de 2026
- Fase: ampliación
- Rama: `feature/novedades-editoriales`

## Qué incluye

`/novedades` es una página pública accesible desde la cabecera y el pie. La selección inicial reúne 12 ediciones en español publicadas en España entre octubre y diciembre de 2026. Está agrupada por mes, de más reciente a más antigua. Cada tarjeta indica título, autoría, género principal, subgénero cuando corresponda y fecha, y enlaza al detalle del libro en INFINITY-CHAPTER.

## Cómo actualizarla

En **Admin → Libros**, crea o abre una ficha. Elige el género principal y los géneros adicionales que correspondan, escribe el subgénero (por ejemplo, Manga) y guarda la **Fecha para Novedades**. Dejar la fecha vacía quita el libro de esta página sin borrarlo del catálogo. La página muestra todos los lanzamientos con fecha de hoy o anterior, ordenados del más reciente al más antiguo. El buscador del catálogo permite combinar el filtro de género con el título, la autoría o el subgénero.

Para añadir novedades por lote, usa la columna `fecha_novedad` en la [plantilla de importación CSV](2026-12-19-importacion-csv-libros.md). Los libros con fecha futura se incorporan a la lista al llegar ese día.

Las novedades usan la misma ficha que el catálogo y aparecen en sus géneros principal y adicionales. La ficha de una novedad no muestra enlaces de compra. Las fuentes de verificación iniciales quedan en [`data/editorial-releases.ts`](../data/editorial-releases.ts).

La portada guardada en **Admin → Libros** también aparece en la tarjeta de Novedades. Si la cambias en otra pestaña, la lista comprueba la última portada al volver a ella. Los libros sin foto muestran un icono de su género.

## Activación en Supabase

1. Confirma cuál es el proyecto que usa Vercel y que tiene la migración de géneros múltiples. Antes de ejecutar la migración en producción, obtén aprobación y confirma que hay una copia de seguridad reciente o exporta los registros existentes correspondientes a los 12 ISBN y sus asociaciones de género.
2. Aplica una vez [`2026122301_editorial_releases.sql`](../supabase/migrations/2026122301_editorial_releases.sql) mediante el proceso habitual de migraciones. Añade dos campos opcionales, conserva las fichas que coincidan por ISBN (o por una coincidencia única de título y autoría sin ISBN), y añade el género editorial como adicional si ya existía otro principal. El resto de títulos se inserta en el catálogo. Las URLs anteriores redirigen a la ficha compartida. Durante la transición, si falta el campo `release_date`, la web mantiene la selección anterior.
   Si el catálogo ya propone el verde salvia en Fantasía pero la tabla de libros aún lo rechaza, la migración amplía esa restricción sin cambiar los colores de las fichas existentes.
3. En una sesión pública, comprueba los 12 libros en `/novedades` y que *Fate Rewinder* aparece en el filtro **Ciencia ficción**. En una sesión editora, comprueba que la ficha abre **Editar libro** y que un cambio guardado aparece en Novedades y en el catálogo; usa una ficha de prueba o restaura el valor tras la comprobación.

La migración se ejecuta en una transacción: un error revierte el lote. Para revertir el despliegue de la aplicación, revierte el PR y conserva las columnas y las filas para no perder ediciones. Si también hay que restaurar los datos, usa la copia previa para restaurar solo las filas y asociaciones afectadas, revisando antes las ediciones posteriores.

## Cómo comprobarlo

1. Ejecuta `npm run dev` y entra en `/novedades` desde el menú principal.
2. Comprueba los saltos a cada mes, el orden de las fechas y que «Ver ficha» abre el detalle del título correcto. En móvil, abre el menú y navega a Novedades sin iniciar sesión.
3. Antes de integrar cambios, ejecuta `npm run lint`, `npm run typecheck`, `npm run build` y `node --test tests/*.test.mjs`. La [prueba SQL](../supabase/tests/editorial_releases.sql) cubre el guardado, la asociación de géneros y los permisos, y revierte sus cambios.

## Verificación

Pasaron lint, tipos, compilación y las 26 pruebas de Node. Se comprobó en PostgreSQL local la inserción de los 12 ISBN, la reutilización de fichas existentes, el guardado atómico de los cambios y el rechazo de ediciones sin permiso. En Edge a 375 px y con la API de Supabase simulada, se abrió una novedad, se cambió su género, subgénero y fecha desde Admin y se verificó el cambio en Novedades y en los filtros del catálogo.
