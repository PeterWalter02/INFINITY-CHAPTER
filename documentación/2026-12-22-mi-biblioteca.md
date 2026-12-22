# Mi biblioteca

- Fecha: 2026-12-22
- Fase: 4 — Biblioteca personal
- Rama: `feature/mi-biblioteca`

## Qué incluye

Desde la ficha de un libro, una persona con sesión iniciada puede pulsar **Guardar en Para leer**. En **Mi biblioteca** (`/biblioteca`) puede mover el libro entre **Para leer**, **Leyendo** y **Leídos**, o quitarlo de su estantería sin afectar al catálogo. La navegación del sitio y **Mi cuenta** enlazan a la biblioteca.

Los libros en **Leídos** muestran un editor para puntuarlos del **1 al 5 en enteros** y escribir una **reseña de hasta 2000 caracteres**, ambos opcionales y editables o borrables en cualquier momento. La puntuación y la reseña son **privadas**: solo se guardan en la fila de la propia cuenta y no se mezclan con la puntuación editorial del catálogo ni se muestran en las fichas públicas. Al mover un libro fuera de **Leídos**, la base de datos borra su puntuación y reseña y la interfaz pide confirmación antes de hacerlo.

## Datos y permisos

[`2026122204_reader_library.sql`](../supabase/migrations/2026122204_reader_library.sql) crea `public.reader_library`. Su clave `(user_id, book_id)` evita duplicados; guardar de nuevo no cambia el progreso. Las políticas RLS permiten leer y escribir solo las filas de la cuenta activa, incluso si otra cuenta tiene permisos de administración. Al eliminar un libro del catálogo o una cuenta de Auth, PostgreSQL elimina sus entradas asociadas. La tabla no requiere una clave secreta nueva en Vercel.

[`2026122205_reader_reviews.sql`](../supabase/migrations/2026122205_reader_reviews.sql) añade `rating`, `review` y `reviewed_at` a la misma tabla, con restricciones de enteros 1–5 y texto de 1 a 2000 caracteres no vacío, y amplía los permisos por columna para `authenticated`. Un disparador `before insert or update` mantiene la regla «solo en Leídos» y actualiza `reviewed_at` cuando cambia la puntuación o la reseña; si el estado deja de ser `read`, deja las tres columnas a null. No se crea ninguna tabla ni bucket adicional.

## Activación y comprobación

1. Aplica en orden las migraciones `2026122204_reader_library.sql` y `2026122205_reader_reviews.sql` en el proyecto de Supabase que utiliza la web.
2. Desde una ficha, inicia sesión y guarda el libro. Abre **Mi biblioteca**, muévelo a **Leyendo** y luego a **Leídos**. Recarga para comprobar que se mantiene.
3. En **Leídos**, elige de 1 a 5 estrellas y escribe una reseña, guarda y recarga para verificar que persisten. Comprueba que puedes editarlas y quitarlas, y que al mover el libro a otra estantería se solicita confirmación y se borran.
4. Quita el libro y comprueba que la ficha del catálogo sigue disponible. Inicia sesión con otra cuenta para verificar que sus estanterías, puntuaciones y reseñas son independientes.
5. `supabase/tests/reader_library.sql` verifica el aislamiento, los permisos, el guardado repetido, los límites de puntuación y reseña, el borrado al salir de **Leídos** y la integridad del borrado con una transacción que se revierte.

Para desactivar la biblioteca en producción sin perder datos, revoca el acceso de `authenticated` y retira el acceso desde la interfaz si procede:

```sql
revoke select, delete on public.reader_library from authenticated;
revoke insert (user_id, book_id, status, rating, review), update (status, rating, review) on public.reader_library from authenticated;
```

## Pruebas realizadas

Pasaron `npm run lint`, `npm run typecheck`, `npm run build` y las 23 pruebas de Node (`node --test tests/*.test.mjs`), incluidas las nuevas validaciones de puntuación y reseña. En Edge, con Supabase simulado, se verificó la pantalla sin sesión y el flujo de guardar, mover de estantería, recargar y quitar con una ventana de 375 píxeles.

Pendiente en este entorno: aplicar la migración `2026122205_reader_reviews.sql` y ejecutar `supabase/tests/reader_library.sql` en PostgreSQL (no hay `psql` ni Docker disponibles), además de comprobar el editor de reseñas con una sesión real y Supabase configurado.
