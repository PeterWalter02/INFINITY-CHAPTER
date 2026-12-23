# Novedades editoriales

- Fecha: 23 de diciembre de 2026
- Fase: ampliación
- Rama: `feature/novedades-editoriales`

## Qué incluye

`/novedades` es una página pública accesible desde la cabecera y el pie. La selección inicial reúne 12 ediciones en español publicadas en España entre octubre y diciembre de 2026. Está agrupada por mes, de más reciente a más antigua. Cada tarjeta indica título, autoría, género principal, subgénero cuando corresponda y fecha, y enlaza al detalle del libro en INFINITY-CHAPTER.

## Cómo actualizarla

Edita [`data/editorial-releases.ts`](../data/editorial-releases.ts). Usa un identificador estable con prefijo `novedad-`, un género principal del catálogo y, si conviene, un subgénero como Manga o Novela gráfica. Añade una sinopsis redactada para la web, la fecha de publicación de la edición en formato `AAAA-MM-DD` y la URL de la fuente que la confirma. No incluyas reservas, anuncios provisionales ni fechas futuras en esta lista de libros ya publicados. Los grupos y el total se generan a partir de los datos y admiten años nuevos sin cambiar la ruta.

La selección es editorial y se actualiza al desplegar el código. Las tarjetas usan los iconos y colores de los géneros del catálogo. La ruta `/libros/[id]` sirve tanto las fichas del catálogo compartido como las de Novedades, que se leen de la selección editorial y no muestran enlaces de compra. Las fuentes de verificación quedan registradas en los datos.

## Cómo comprobarlo

1. Ejecuta `npm run dev` y entra en `/novedades` desde el menú principal.
2. Comprueba los saltos a cada mes, el orden de las fechas y que «Ver ficha» abre el detalle del título correcto. En móvil, abre el menú y navega a Novedades sin iniciar sesión.
3. Antes de integrar cambios, ejecuta `npm run lint`, `npm run typecheck`, `npm run build` y `node --test tests/*.test.mjs`.

## Verificación inicial

Pasaron lint, tipos, compilación y las 26 pruebas de Node. En Edge, con la compilación local y anchos de 1440, 375 y 320 píxeles, se comprobó la navegación desde Inicio sin iniciar sesión, las 12 tarjetas en orden descendente, el salto a octubre con teclado y la ausencia de desplazamiento horizontal. También se verificó que cada tarjeta abre el detalle del título correcto, con su fecha y sinopsis, y que Manga aparece como subgénero de Ciencia ficción.
