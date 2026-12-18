# Identidad provisional y página principal

- Fecha: 2026-12-14
- Fases: 0C y 1
- Rama: `feature/initial-homepage`

> Esta entrada recoge la propuesta inicial. Para la identidad que se muestra actualmente, consultar el [rediseño editorial](2026-12-14-rediseno-editorial.md).

## Objetivo

Crear una portada literaria en español que permita descubrir el catálogo de prueba y sirva para revisar la primera propuesta de marca.

## Cambios realizados

La portada sigue el orden acordado: cabecera, carrusel, buscador, géneros, destacados, recomendaciones y pie de página. Presenta diez libros ficticios y diez géneros; se muestran cinco destacados inicialmente. La búsqueda por título o autoría ignora tildes y mayúsculas, se combina con un filtro de género y ofrece un estado vacío. Las puntuaciones y recomendaciones están identificadas como demostración. La cabecera distingue las secciones pendientes y abre un aviso informativo desde el icono de perfil.

## Decisiones técnicas y motivos

- **Referencias consultadas:** [Five Books](https://fivebooks.com/) para categorizar el descubrimiento y recomendar con contexto; [Penguin Random House](https://www.penguinrandomhouse.com/) para dar presencia visual a las portadas dentro de selecciones editoriales. Fable devolvió una pantalla que requiere JavaScript y Literal y StoryGraph restringieron la consulta: no se usaron como referencias visuales verificadas. No se reutilizaron diseños ni recursos de esos sitios.
- **Propuesta «Atlas de historias»:** se consideraron una base oscura de cine y una gama de papel con arcilla. Se eligió papel cálido (`#f7f6f0`), tinta (`#192b24`), bosque (`#142b24`) y lima (`#dcebab`): el contraste permite reservar la inmersión al carrusel, mantener el catálogo luminoso y distinguir las acciones sin recurrir a una estética comercial. La marca tipográfica y el símbolo de infinito son provisionales.
- **Tipografía:** Fraunces en titulares y Manrope para navegación, cuerpo y controles. Los WOFF2 latinos proceden de [Google Fonts](https://fonts.google.com/) y se sirven localmente con `next/font/local`. Se conservan las licencias SIL Open Font License 1.1 en `app/fonts/` ([Fraunces](https://github.com/google/fonts/tree/main/ofl/fraunces), [Manrope](https://github.com/google/fonts/tree/main/ofl/manrope)).
- **Ilustraciones:** las tres composiciones de `public/atlas/`, los motivos de las portadas y la iconografía se crearon para el prototipo. Las ilustraciones SVG de hero se sirven sin conversión a ráster y la primera se precarga. No hay fotografías ni portadas editoriales de terceros.
- **Interactividad acotada:** el carrusel avanza cada diez segundos, se detiene al navegar manualmente, al entrar con teclado y al posar el puntero mientras permanezca encima. Respeta `prefers-reduced-motion` al iniciar y permite reproducción explícita. Los datos no salen del navegador. La ruta, el pie y las recomendaciones se renderizan en servidor; el menú, el carrusel y el explorador se hidratan para gestionar sus eventos.

## Archivos relevantes

- `app/globals.css`: tokens de tipografía, colores, espaciado y radios; expuestos a Tailwind con `@theme inline`.
- `components/hero-carousel.tsx`: navegación, reproducción y accesibilidad del carrusel.
- `components/catalog-explorer.tsx`, `components/book-card.tsx` y `components/book-cover.tsx`: exploración y representación de libros.
- `data/catalog.ts` y `data/home-editorial.ts`: colección ficticia, diapositivas y recomendaciones.

## Cómo comprobar el funcionamiento

Seguir los comandos de [configuración inicial](2026-12-14-configuracion-inicial.md). En `/`, usar las flechas, los indicadores y la pausa del carrusel. Buscar `orbita` o `ines valverde`, combinar la consulta con «Fantasía» para ver el estado vacío y limpiar los filtros. En móvil, abrir el menú, cerrarlo con `Escape` y probar «Explorar».

## Pruebas realizadas y resultados

- Capturas revisadas en Chrome de escritorio (1440 px), tablet emulada (820 px) y móvil emulado (390 px); comprobación adicional de desbordamiento a 320 px.
- Pruebas en Chrome con Playwright del avance automático, pausa, reanudación, navegación manual y por teclado, acciones del hero, búsqueda, filtros, estado vacío, accesos internos, perfil informativo y menú móvil. Se comprobaron los recursos locales y que los flujos no lanzaran peticiones a terceros.
- Axe no detectó incidencias en los estados comprobados: las tres diapositivas en escritorio, resultados vacíos y menú móvil abierto. Es una comprobación parcial de accesibilidad y no sustituye una revisión con lectores de pantalla o en dispositivos físicos. Las herramientas de navegador se usaron fuera del repositorio.

## Limitaciones o tareas pendientes

La selección editorial y las recomendaciones son estáticas. Como siguiente etapa, tras revisar la propuesta con Ana y Rubén, se sugiere acordar el modelo de catálogo y la procedencia de los metadatos y las portadas antes de definir la integración con Supabase, la búsqueda real y las fichas públicas.

## Propuestas de logo para comparar (2026-12-18)

La carpeta `public/logos/` reúne seis símbolos originales en SVG, estáticos y transparentes. La [galería local](http://localhost:3000/logos/index.html) muestra cada uno en grande, a 16 px y junto al nombre de la web. Las propuestas cargan en móvil y escritorio y quedan pendientes de elección por Ana y Rubén.
