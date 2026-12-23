# Géneros del atlas: Manga e Infantil

- Fecha: 23 de diciembre de 2026
- Fase: Catálogo y Administración
- Rama: `feature/novedades-editoriales`

## Qué cambia

Las únicas incorporaciones que se mantienen en el atlas de Inicio y en el panel son Manga (🌸, rosa) e Infantil (🚀, verde lima). Se retiran los otros 37 géneros de la ampliación anterior. Los libros afectados recuperan su género previo y la etiqueta retirada queda como nota de subgénero. Manga conserva sus asociaciones, por ejemplo, Ciencia ficción en *Fate Rewinder*.

## Cómo usar los géneros en futuras altas

Elige un género ya existente en **Admin → Libros**. En un CSV, usa `genero` para el principal o `generos_adicionales` para otras categorías. Por ejemplo, `Manga` como principal y `Ciencia ficción` como adicional. `fecha_novedad` solo controla cuándo se muestra la ficha en Novedades; no crea géneros. El campo libre de subgénero es una nota para matices que no sean filtros.

## Despliegue y recuperación

La [migración de ajuste](../supabase/migrations/2026122304_keep_manga_and_infantil.sql) recupera los géneros previos antes de retirar los filtros, y crea Infantil si falta en el catálogo. Conserva los libros y las demás asociaciones. Guarda una copia de las categorías y asociaciones afectadas antes de aplicar la migración en producción. Si es necesario deshacer el ajuste, restaura primero los géneros retirados y luego únicamente las categorías y asociaciones afectadas a partir de esa copia, comprobando si hubo ediciones posteriores.

Para verificarlo, abre **Inicio → Géneros → Manga**, comprueba que *Fate Rewinder* aparece y verifica que también sigue en **Ciencia ficción**. Comprueba que Infantil está disponible y que los demás géneros retirados ya no aparecen en el atlas ni en el editor.
