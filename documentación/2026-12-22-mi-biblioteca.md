# Mi biblioteca

- Fecha: 2026-12-22
- Fase: 4 — Biblioteca personal
- Rama: `feature/mi-biblioteca`

## Qué incluye

Desde la ficha de un libro, una persona con sesión iniciada puede pulsar **Guardar en Para leer**. En **Mi biblioteca** (`/biblioteca`) puede mover el libro entre **Para leer**, **Leyendo** y **Leídos**, o quitarlo de su estantería sin afectar al catálogo. La navegación del sitio y **Mi cuenta** enlazan a la biblioteca.

## Datos y permisos

[`2026122204_reader_library.sql`](../supabase/migrations/2026122204_reader_library.sql) crea `public.reader_library`. Su clave `(user_id, book_id)` evita duplicados; guardar de nuevo no cambia el progreso. Las políticas RLS permiten leer y escribir solo las filas de la cuenta activa, incluso si otra cuenta tiene permisos de administración. Al eliminar un libro del catálogo o una cuenta de Auth, PostgreSQL elimina sus entradas asociadas. La tabla no requiere una clave secreta nueva en Vercel.

## Activación y comprobación

1. Aplica la migración en el proyecto de Supabase que utiliza la web.
2. Desde una ficha, inicia sesión y guarda el libro. Abre **Mi biblioteca**, muévelo a **Leyendo** y luego a **Leídos**. Recarga para comprobar que se mantiene.
3. Quita el libro y comprueba que la ficha del catálogo sigue disponible. Inicia sesión con otra cuenta para verificar que sus estanterías son independientes.
4. `supabase/tests/reader_library.sql` verifica el aislamiento, los permisos, el guardado repetido y la integridad del borrado con una transacción que se revierte.

Para desactivar la biblioteca en producción sin perder datos, revoca el acceso de `authenticated` y retira el acceso desde la interfaz si procede:

```sql
revoke select, delete on public.reader_library from authenticated;
revoke insert (user_id, book_id, status), update (status) on public.reader_library from authenticated;
```

## Pruebas realizadas

Pasaron lint, tipos, compilación, las 21 pruebas de Node y las pruebas SQL de biblioteca, catálogo y usuarios en PostgreSQL local. En Edge, con Supabase simulado, se verificó la pantalla sin sesión y el flujo de guardar, mover de estantería, recargar y quitar con una ventana de 375 píxeles.
