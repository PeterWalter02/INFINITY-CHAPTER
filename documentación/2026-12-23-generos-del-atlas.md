# Géneros del atlas: Manga, Novela gráfica y otras categorías

- Fecha: 23 de diciembre de 2026
- Fase: Catálogo y Administración
- Rama: `feature/novedades-editoriales`

## Qué cambia

Manga, Novela gráfica y las demás categorías conocidas pasan a ser géneros del catálogo, seleccionables en el atlas de Inicio y en el panel. Las fichas reclasificadas mantienen el género anterior como adicional para conservar los filtros previos. Cada género añadido tiene un emoji y un color distintos en el [registro de estilos](../data/promoted-genres.ts).

## Cómo usar los géneros en futuras altas

Elige un género ya existente en **Admin → Libros**. En un CSV, usa `genero` para el principal o `generos_adicionales` para otras categorías. Por ejemplo, `Manga` como principal y `Ciencia ficción` como adicional. `fecha_novedad` solo controla cuándo se muestra la ficha en Novedades; no crea géneros. El campo libre de subgénero es una nota para matices que no sean filtros.

## Despliegue y recuperación

La [migración](../supabase/migrations/2026122303_promote_atlas_genres.sql) amplía las paletas permitidas, añade los géneros y convierte las etiquetas conocidas en una transacción. Antes de aplicarla en producción, guarda el género y subgénero originales y las asociaciones de las fichas afectadas. Publica primero el código que reconoce los emoji y colores. Para recuperar datos, restaura las categorías originales de las fichas afectadas y sus asociaciones a partir de la copia previa, comprobando antes si se editaron después del cambio.

Para verificarlo, abre **Inicio → Géneros → Manga**, comprueba que *Fate Rewinder* aparece y verifica que también sigue en **Ciencia ficción**. Comprueba en Admin que ambos géneros se pueden seleccionar, y en Novedades que la ficha muestra el género del catálogo.
