# Géneros administrables y libros asociados

- Fecha: 2026-12-18
- Fase: 5 (administración del catálogo)
- Issue o rama (si existe): `fix/fichas-fondo-iconos`

## Objetivo

Permitir que una cuenta de administración cree, renombre y elimine géneros desde `/admin`, y que esos géneros estén disponibles al crear libros, al reasignar libros existentes y en la navegación pública.

## Cambios realizados

- Nueva tabla `public.genres` con `id`, `name`, `icon`, `tone` y `default_cover_tone`, sembrada con los diez géneros originales.
- `books.genre` pasa de una lista cerrada a una clave foránea hacia `genres`, con `on delete restrict` y `on update cascade`.
- Lectura pública de géneros; altas, cambios y borrados restringidos a cuentas autorizadas por `can_edit_catalog()`.
- Nueva sección «Géneros» en el panel de administración con listado, formulario de alta/edición, icono, color de sección y color de portada por defecto.
- Los selectores de género del panel, el filtro de la estantería, las tarjetas, las portadas y las fichas públicas usan los géneros cargados desde Supabase.
- `supabase/tests/catalog_permissions.sql` añade comprobaciones de lectura anónima, escritura solo para editores, género inexistente y borrado con libros asociados.

## Decisiones técnicas y motivos

- La tabla de géneros evita duplicar la lista en código y permite que un libro apunte a un género creado por una administradora. La lista de `data/catalog.ts` se conserva solo como respaldo mientras carga Supabase o si la conexión falla.
- El identificador es inmutable: el nombre, el icono y los colores se pueden editar, pero cambiar el `id` obligaría a reescribir todos los libros que lo usan.
- Los iconos y tonos disponibles son los ya implementados en la interfaz; un género nuevo no necesita SVG nuevos. Si no se encuentra el motivo de portada, se usa el de fantasía.
- `on delete restrict` impide borrar un género en uso; el panel muestra un mensaje para reasignar primero sus libros.
- La autorización sigue apoyándose en la RPC `can_edit_catalog()` y en las políticas RLS; ocultar botones no sustituye a esas comprobaciones.

## Archivos relevantes

- `supabase/migrations/2026121901_admin_genres.sql`
- `supabase/tests/catalog_permissions.sql`
- `data/catalog.ts`, `data/supabase-catalog.ts`
- `components/catalog-provider.tsx`, `components/book-admin.tsx`, `components/catalog-explorer.tsx`, `components/book-card.tsx`, `components/book-cover.tsx`
- `app/libros/[id]/page.tsx`, `app/admin/admin.css`

## Cómo comprobar el funcionamiento

1. Aplicar la migración `2026121901_admin_genres.sql` en el proyecto de Supabase de desarrollo antes de probar esta versión de la web.
2. Ejecutar `npm ci` y `npm run dev`; abrir `http://localhost:3000/admin` e iniciar sesión con una cuenta autorizada.
3. En «Géneros», pulsar «Añadir género», rellenar nombre e identificador, elegir icono y colores y guardar. Comprobar que aparece en el listado y en el selector de género del formulario de libros.
4. Crear un libro con el género nuevo y editar otro libro para cambiarle el género. Verificar que la tarjeta, el filtro «Explora el atlas» y la ficha pública muestran el nombre elegido.
5. Cambiar el nombre de un género y comprobar que los libros siguen asociados. Intentar borrarlo sin reasignar sus libros: debe aparecer el aviso de que todavía tiene libros.
6. Entrar con una cuenta lectora: no debe verse el panel de administración; intentar escribir en `genres` desde SQL con esa cuenta debe fallar.

## Pruebas realizadas y resultados

- `npm run typecheck`: correcto.
- `npm run lint`: correcto, sin avisos.
- `npm run build`: correcto; genera las rutas `/`, `/admin`, `/cuenta` y `/libros/[id]`.
- No se ha aplicado la migración ni ejecutado `supabase/tests/catalog_permissions.sql`: en este entorno no hay `psql` ni CLI de Supabase configurada, y no se han modificado servicios remotos.
- No se han verificado los formularios en un navegador; queda pendiente la comprobación visual con la migración aplicada.

## Limitaciones o tareas pendientes

- Aplicar la migración en Supabase de desarrollo y ejecutar la prueba SQL antes de desplegar.
- Comprobar el panel en móvil y escritorio con una cuenta de administración y otra lectora.
- Si se quiere permitir cambiar el identificador de un género, hará falta una migración que actualice `books.genre` de forma coordinada.
