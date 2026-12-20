# Fichas públicas y enlaces de lectura

- Fecha: 2026-12-17
- Fase: 2 — Catálogo
- Rama: `feature/fichas-publicas`

Desde la portada, pulsa la tarjeta de un libro o el enlace de una recomendación para abrir `/libros/<id>`. La ficha es pública y muestra portada, título, autoría, género, sinopsis y una puntuación de 1 a 5 (con relleno parcial para decimales). En **Dónde leer** distingue papel y digital. Los enlaces iniciales abren búsquedas por título y autor en las tiendas; no confirman disponibilidad. Puedes sustituirlos por enlaces a ediciones concretas o dejarlos en blanco.

## Ajuste visual (2026-12-18)

- Las fichas comparten el fondo de papel beige de «Libros destacados», sin iconos decorativos.
- La cabecera, el pie y la pestaña del navegador comparten el mismo [marcapáginas estático y transparente](../app/icon.svg).
- Se comprobó en Chrome de escritorio y móvil que la ficha conserva su lectura y que el logo no cambia al pasar el puntero. Lint, TypeScript y compilación correctos.

## Activar y comprobar

1. Aplica en el Supabase de desarrollo las migraciones pendientes del catálogo, incluidas [`2026121701_book_details.sql`](../supabase/migrations/2026121701_book_details.sql) y [`2026121702_fix_book_links.sql`](../supabase/migrations/2026121702_fix_book_links.sql), antes de conectar esta versión de la web. La primera completa las fichas de los títulos iniciales existentes por título y autoría; no repone libros eliminados. Para una base nueva, ejecuta las migraciones y después `supabase/seed.sql`.
2. Ejecuta `npm run dev`. Abre la portada sin iniciar sesión, pulsa un libro y comprueba su ficha, la fuente y los enlaces. Copia la URL a una ventana privada para verificar el acceso público.
3. En `/admin`, elige un libro. Pega un enlace de Goodreads u otra web en **Enlace a la fuente** y prueba a dejar **Puntuación** en blanco. En **Dónde leer**, edita o elimina los enlaces de Fnac, Casa del Libro, Amazon o Kindle. Puedes pegar los enlaces con o sin `https://`. Guarda, recarga el editor y comprueba el resultado en **Ver ficha pública**.
4. Comprueba los permisos con `supabase/tests/catalog_permissions.sql` en desarrollo. La lectura sigue abierta; solo las cuentas ya autorizadas pueden modificar los campos. Se admiten enlaces HTTPS y se comprueba que cada tienda apunte a su dominio.
5. Inicia sesión con una cuenta autorizada y abre la ficha pública. **Editar este libro** abre `/admin?libro=<id>` con el formulario de ese libro y enfoca su encabezado. Con una cuenta lectora o sin sesión no aparece el botón; abrir la URL manualmente sigue requiriendo permisos de edición.

## Procedencia de las puntuaciones

Medias de lectores consultadas en las fichas públicas de Goodreads. Son valores iniciales contrastados, no se actualizan automáticamente y se distinguen de las valoraciones editoriales sin enlace. Las sinopsis son de redacción propia.

| Libro | Valoración inicial |
| --- | ---: |
| El hobbit | [4,30](https://www.goodreads.com/book/show/5907) |
| Orgullo y prejuicio | [4,30](https://www.goodreads.com/book/show/1885) |
| El sabueso de los Baskerville | [4,13](https://www.goodreads.com/book/show/8921) |
| Dune | [4,29](https://www.goodreads.com/book/show/44767458) |
| La casa de Bernarda Alba | [3,91](https://www.goodreads.com/book/show/22995.La_casa_de_Bernarda_Alba) |
| La chica del tren | [3,96](https://www.goodreads.com/book/show/22557272) |
| Drácula | [4,03](https://www.goodreads.com/book/show/17245) |
| Los juegos del hambre | [4,36](https://www.goodreads.com/book/show/2767052) |
| Los pilares de la Tierra | [4,35](https://www.goodreads.com/book/show/5043) |
| El infinito en un junco | [4,23](https://www.goodreads.com/book/show/51554723-el-infinito-en-un-junco) |

## Verificación y despliegue

- Lint, TypeScript y compilación correctos.
- PostgreSQL 16 local: se probaron una instalación nueva con los diez libros, la actualización de una base con datos existentes y los permisos de lectura, escritura y borrado. Se rechazaron puntuaciones fuera de rango y enlaces inválidos.
- Chrome con Supabase simulado: se comprobó la navegación desde el catálogo, la ficha en móvil y escritorio, los estados de libro ausente y servicio no disponible y la edición de enlaces en Admin.

## Corrección del guardado de enlaces

- El guardado de libros con enlaces de tienda fallaba porque la validación intentaba resolver una función auxiliar en el esquema privado con el rol del editor. La nueva migración resuelve esa referencia al definir la función, sin abrir el esquema privado ni cambiar los permisos de edición. También permite guardar una fuente sin puntuación.
- PostgreSQL 16 local: se reprodujo el error de permisos antes de la corrección. Después de migrar, pasó la prueba de permisos, escritura, lectura pública y borrado en transacción.
- Chrome con Supabase simulado: se comprobó el guardado con y sin `https://`, la persistencia tras recargar, la visualización sin puntuación en la ficha pública, el rechazo de un enlace inválido y la eliminación. Lint, TypeScript y compilación correctos.
- `2026121702_fix_book_links.sql` se aplicó y quedó registrada en `infinity-chapter-dev`. En una transacción revertida se verificó que el rol editor puede guardar y quitar enlaces, que los lectores anónimos ven los enlaces guardados y que una cuenta sin permiso no puede modificarlos.
- El esquema remoto ya tenía los campos de `2026121701_book_details.sql`, aunque esa versión no está en el historial. Quedan pendientes el despliegue del formulario actualizado y, por separado, la migración `2026121602_catalog_delete_and_sage.sql`: la prueba completa detectó que el entorno todavía no admite el tono `sage` ni permite a los editores eliminar libros.
