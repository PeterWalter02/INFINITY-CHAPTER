# Catálogo compartido con Supabase

- Fecha: 2026-12-16
- Fase: 2 — Catálogo y acceso de editores
- Rama: `chore/supabase-catalog-seed`

## Objetivo

Mostrar los mismos libros en la portada y en `/admin`, y guardar los cambios de las cuentas autorizadas en el proyecto compartido `infinity-chapter-dev`.

## Cambios realizados

- La portada consulta `public.books`; conserva la búsqueda, los filtros, los destacados y las recomendaciones. Consulta de nuevo el catálogo al volver a la pestaña.
- `/admin` utiliza Supabase Auth con correo y contraseña. La función `can_edit_catalog()` comprueba el identificador de la cuenta en `private.catalog_editors`. Las políticas de PostgreSQL y Storage comprueban el permiso en cada escritura.
- Los diez géneros tienen colores distintos en sus tarjetas y en sus portadas predeterminadas. Al crear un libro en `/admin`, el género preselecciona el color (por ejemplo, coral para Romance y dorado para Juvenil). El color se puede ajustar manualmente y los libros existentes conservan el suyo al editarlos.
- Las portadas se suben al bucket público `book-covers` con un límite de 5 MB y tipos JPEG, PNG y WebP. La tabla guarda la ruta, no el archivo.
- La migración `20261216_share_catalog.sql` conserva las filas existentes y asigna referencias estables a las dos recomendaciones. El `seed.sql` incluye esas referencias para instalaciones nuevas.
- La migración `2026121601_expand_cover_palette.sql` amplía los colores admitidos por Supabase sin modificar los libros ya guardados.

## Dar acceso al panel de la web

La invitación a la organización sirve para el panel de Supabase. Para iniciar sesión en `/admin`, cada persona necesita además su propia cuenta de Supabase Auth y autorización como editora:

1. En `infinity-chapter-dev`, abre **Authentication → Users → Add user → Create user**. Crea la cuenta con su correo y una contraseña propia, y marca **Auto Confirm User** si ya has comprobado el correo. Copia el **User UID** que aparece en la lista. Si la cuenta ya existe, solo necesitas su UID.
2. Desde **SQL Editor**, ejecuta esta consulta sustituyendo `UID_DE_LA_CUENTA` por el UID copiado. Repite el paso para cada persona autorizada.

   ```sql
   insert into private.catalog_editors (user_id)
   values ('UID_DE_LA_CUENTA'::uuid)
   on conflict (user_id) do nothing;
   ```

3. Entra en [`/admin`](http://localhost:3000/admin) con el correo y la contraseña de esa cuenta. Usa la URL del despliegue si probáis la web publicada.

Para quitar el permiso, elimina únicamente ese `user_id` de `private.catalog_editors` desde SQL Editor. La cuenta seguirá existiendo en Auth.

## Cómo comprobar el funcionamiento

1. Configura `.env.local` con la URL y la clave publicable de `infinity-chapter-dev` y ejecuta `npm run dev`. Para una previsualización, configura las mismas dos variables en su entorno de Vercel.
2. Abre la portada y busca uno de los diez libros iniciales por título o autoría. Prueba también el filtro de género.
3. En `/admin`, inicia sesión con una cuenta editora y guarda un libro con una portada. Comprueba la fila en **Table Editor → books** y abre la portada desde una ventana privada o un segundo navegador.
4. Comprueba que sin iniciar sesión solo aparece el formulario de acceso y que una cuenta sin autorización no puede editar.

## Pruebas realizadas y resultados

- `npm run lint`, `npm run typecheck` y `npm run build` terminaron correctamente.
- Tras aplicar la migración en `infinity-chapter-dev`, la API pública devolvió los diez libros, cinco destacados y dos recomendaciones. Rechazó una inserción anónima.
- `supabase/tests/catalog_permissions.sql` comprobó que una identidad editora puede insertar y actualizar libros y asociar portadas, que las escrituras sin permiso se bloquean y que las fichas se pueden leer sin iniciar sesión. La prueba revierte todos sus datos.
- En Chrome se comprobaron la carga del catálogo compartido, la búsqueda por título y autoría, los filtros, el estado vacío, el reintento en móvil y el formulario de acceso de `/admin` sin sesión.

## Limitaciones o tareas pendientes

- No se ha probado la carga de un archivo completo desde `/admin` con una cuenta real: aún no se han dado de alta las cuentas editoras.
- Los libros y las portadas guardados anteriormente en IndexedDB no se importan automáticamente.
- Sustituir o quitar una portada no borra el archivo anterior de Storage. La ficha deja de usarlo al guardar el cambio.

## Eliminar libros y color de Fantasía

Aplica las migraciones pendientes de Supabase en orden, incluida `supabase/migrations/2026121602_catalog_delete_and_sage.sql`. Esta permite borrar fichas solo a las cuentas editoras y cambia al verde salvia claro los libros de Fantasía que todavía usan el color predeterminado anterior (`forest`). Los demás colores guardados se conservan; el color predeterminado de No ficción es verde petróleo.

Para comprobar el flujo, crea un libro de prueba en **Admin**. Selecciónalo, pulsa **Eliminar libro** y cancela para comprobar que la ficha sigue en la estantería. Vuelve a pulsar el botón, confirma y verifica que ya no aparece al recargar la portada. El borrado elimina la ficha, pero conserva el archivo de portada en Storage.

En PostgreSQL 16 local se comprobaron la migración de colores y los permisos de cuentas editoras, lectoras y anónimas. En Chrome, con Supabase simulado, se verificaron los colores, la visibilidad del botón según el permiso, la cancelación, el mensaje de error y la desaparición de la ficha al confirmar.

### Restaurar el borrado en producción

El 22 de diciembre se comprobó que en el proyecto desplegado faltaban el permiso `DELETE` y la política de borrado de `public.books`, aunque el panel ya reconocía a los administradores. Aplica [la migración de reparación](../supabase/migrations/2026122203_restore_book_delete.sql) en el SQL Editor del proyecto que usa Vercel. Es repetible y no modifica filas; se limita al permiso de borrado, sin volver a aplicar el cambio histórico de color.

Para verificar, elimina desde el panel un libro de prueba con un género secundario y comprueba que desaparece también su asociación. Las cuentas lectoras no pueden borrar fichas. Para volver al estado anterior del proyecto afectado, ejecuta `revoke delete on public.books from authenticated; drop policy if exists books_editor_delete on public.books;`. Esto deshabilita el borrado; no recupera libros que se hayan eliminado después de activar el permiso.
