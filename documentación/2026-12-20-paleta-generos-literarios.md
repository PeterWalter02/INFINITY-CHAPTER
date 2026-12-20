# Iconos y paleta de los géneros literarios

- Fecha: 2026-12-20
- Fase: Catálogo y administración
- Rama: `feature/generos-multiples-lgbtiq`

## Objetivo

Diferenciar los géneros que compartían colores e iconos en el atlas y dar a sus libros un color de portada coherente con el género principal.

## Cambios realizados

| Género | Icono | Color |
| --- | --- | --- |
| Aventuras | Brújula | Terracota |
| Poesía | Pluma | Malva rosado |
| Literatura social | Comunidad | Azul petróleo |
| Teatro | Máscaras teatrales | Carmín |
| Narrativa | Marcapáginas | Azul tinta |
| Narrativa psicológica | Cerebro | Bígaro |
| Clásicos | Columnas | Pergamino |

## Decisiones técnicas y motivos

- Supabase sigue siendo la fuente de los iconos y tonos. La migración amplía las paletas admitidas y actualiza `genres.icon`, `genres.tone` y `genres.default_cover_tone`, además de `books.tone` para los libros de los siete géneros principales. Los identificadores existentes se conservan, incluido `k` para Narrativa.
- El color se aplica al marco de la imagen original o a la portada ilustrada si falta la imagen. Se conserva la prioridad visual del arcoíris en los libros asociados a LGBTIQ+.
- El panel propone el color del nuevo género al asignarlo como principal. El editor todavía puede elegir otro color; los libros existentes solo se recolorean en bloque al ejecutar esta migración.

## Archivos relevantes

- `supabase/migrations/2026122002_literary_genre_styles.sql`: restricciones, valores de los géneros y actualización de los colores base de los libros.
- `data/catalog.ts`, `components/icon.tsx` y `components/book-admin.tsx`: paletas, iconos y opciones del panel.
- `app/globals.css`, `components/catalog.css` y `components/book-cover.tsx`: colores y motivos compartidos.

## Cómo comprobar el funcionamiento

1. Aplicar `2026122002_literary_genre_styles.sql` en el Editor SQL de Supabase. Si todavía está pendiente `2026122001_book_genres_rainbow.sql`, aplicarla primero.
2. Abrir la portada con `npm run dev`. Seleccionar cada género y revisar el atlas, un libro con imagen y una portada provisional.
3. En `/admin`, cambiar el género principal de una ficha de prueba y comprobar que el formulario propone su color en la vista previa.

## Pruebas realizadas y resultados

- Pasaron lint, comprobación de tipos, compilación y las 16 pruebas de Node.
- En PostgreSQL 16 local se verificaron los siete tonos e iconos, la actualización por género principal, la conservación de colores e iconos permitidos anteriormente y la integridad de las portadas, los géneros y las asociaciones. Pasaron las pruebas SQL de permisos.
- En Edge, a 1440 y 375 píxeles, se verificaron las siete tarjetas, los siete fondos, los motivos de las portadas provisionales y la URL de las portadas originales usando el catálogo público y los estilos de la migración local.

## Limitaciones o tareas pendientes

Los siete estilos ya están registrados en Supabase remoto. Para verlos en el sitio publicado hace falta desplegar también esta versión de la web.
