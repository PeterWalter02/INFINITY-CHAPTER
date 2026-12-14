# Rediseño editorial del inicio

- Fecha: 2026-12-14
- Fases: 0C y 1
- Rama: `feature/initial-homepage`

## Objetivo

Aplicar la referencia visual acordada por Ana y Rubén a la portada existente: continuidad entre cabecera y hero, lectura cálida, fotografía y formas orgánicas.

## Cambios realizados

- La cabecera salvia y el hero sobre papel beige comparten el mismo marco. Una onda de dos capas une el libro central, las miniaturas y el buscador con el fondo verde.
- Cada diapositiva presenta una fotografía recortada con transparencia. Las tarjetas fotográficas funcionan como selectores y muestran cuál está activa. Se conservan las flechas, el control de reproducción y el manejo por teclado.
- La textura de papel, los trazos originales y los contornos irregulares se repiten en géneros, destacados y recomendaciones. La marca sigue siendo provisional y las portadas del catálogo siguen representando títulos ficticios.

## Decisiones técnicas y motivos

Las fotografías se sirven en WebP desde `public/lecturas/`. Se recortaron y ajustaron de color para integrarlas en la composición. Las seis juntas pesan aproximadamente 150 KiB. No se incorporaron dependencias al proyecto ni se hacen peticiones a Pexels desde la aplicación.

| Diapositiva | Fotografía principal | Miniatura |
| --- | --- | --- |
| Historias por descubrir | [Pages of Open Book — Roman Stavila](https://www.pexels.com/photo/pages-of-open-book-27117282/) | [Opened Book — lil artsy](https://www.pexels.com/photo/opened-book-1132577/) |
| Viajes de papel | [Flipping of Pages of a Book — Mikhail Nilov](https://www.pexels.com/photo/flipping-of-pages-of-a-book-8236200/) | [Stacked Opened Books — Megan Lee](https://www.pexels.com/photo/stacked-opened-books-8447618/) |
| Lecturas sin prisa | [A Close-up Shot on an Open Book](https://www.pexels.com/photo/a-close-up-shot-on-an-open-book-9118642/) | [Open Books Beside Glass Vase — Nataliya Vaitkevich](https://www.pexels.com/photo/open-books-beside-glass-vase-with-flowers-on-a-black-surface-7488127/) |

La [licencia de Pexels](https://www.pexels.com/license/) permite el uso en sitios web y la edición de las fotografías. La imagen de referencia se usó como guía de composición, no como recurso de la aplicación.

## Archivos relevantes

- `app/globals.css`, `components/site.css`: paleta, textura, marco y cabecera.
- `components/hero-carousel.tsx`, `components/hero-carousel.css`, `components/hero-doodles.tsx`: composición y selectores del carrusel.
- `components/catalog.css`: continuidad del buscador, géneros y tarjetas de libros.
- `public/lecturas/`: seis WebP y la textura SVG.

## Cómo comprobar el funcionamiento

Ejecutar `npm run dev`, abrir <http://localhost:3000> y elegir cada diapositiva desde sus miniaturas. Verificar el buscador y los géneros en el mismo orden que en la [primera portada](2026-12-14-identidad-y-pagina-principal.md).

## Pruebas realizadas y resultados

- `npm run lint`, `npm run typecheck` y `npm run build` correctos. La compilación devolvió HTTP 200 en local.
- Se corrigió un HTTP 500 del servidor de desarrollo al resolver `hero-carousel.css` desde `globals.css`. El carrusel importa ahora su hoja directamente; se verificaron HTTP 200, los estilos y el cambio de diapositiva en el servidor que ya estaba abierto.
- Revisión visual en Chrome a 1440, 820 y 390 px, y comprobación adicional de desbordamiento a 320 px.
- En Playwright se verificaron las tres fotografías, avances automáticos y manuales, selección por miniatura, teclado, pausa/reanudación, movimiento reducido, enlaces, menú móvil, búsqueda y filtros. Axe no detectó incidencias en los estados verificados.

## Limitaciones o tareas pendientes

La revisión se realizó en Chrome con tamaños emulados; no sustituye pruebas en dispositivos físicos o con lectores de pantalla. El rediseño está en `feature/initial-homepage`.
