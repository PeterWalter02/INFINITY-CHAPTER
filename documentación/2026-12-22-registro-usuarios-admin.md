# Registro de usuarios en administración

- Fecha: 2026-12-22
- Fase: Administración y autenticación
- Rama: `feature/registro-usuarios-admin`

## Objetivo y cambios

**Admin → Usuarios** (`/admin/usuarios`) muestra una tabla paginada de cuentas registradas: nombre de usuario (si existe), correo, fecha de alta, último inicio de sesión y rol. Las personas que navegan sin cuenta no aparecen. El último inicio de sesión es el que registra Supabase Auth; no se recogen visitas, direcciones IP ni actividad de navegación.

Un administrador puede eliminar una cuenta lectora tras confirmar. La API elimina las fotos del perfil desde Storage y después la cuenta desde Auth; el perfil SQL se elimina en cascada. Las cuentas administradoras están protegidas. Si falla Auth después de limpiar Storage, la cuenta sigue existiendo pero puede haber perdido su foto; se puede reintentar la eliminación. Borrar una cuenta impide nuevos inicios de sesión, pero un token ya emitido puede durar hasta su expiración.

Desde la rama `feature/alta-administradores`, un administrador existente también puede pulsar **Hacer administrador** en una cuenta registrada con correo confirmado. Tras confirmar, la cuenta obtiene los mismos permisos de catálogo y gestión de usuarios. Si ya tiene una sesión abierta, puede recargar para que aparezca el panel. El alta pública sigue creando cuentas lectoras.

## Decisiones técnicas y archivos

- `supabase/migrations/2026122201_admin_users.sql`: valida la sesión con el permiso de administración existente (`can_edit_catalog`) antes de devolver datos o autorizar la eliminación. No se crea una tabla de seguimiento ni se modifica el acceso a los perfiles.
- `supabase/migrations/2026122202_admin_grant_role.sql`: valida el rol de quien hace la petición y que la cuenta de destino esté activa y tenga el correo confirmado. Reutiliza `private.catalog_editors` para guardar el rol y no requiere una clave secreta.
- `app/api/admin/users/route.ts`: responde sin caché; usa la sesión del administrador para consultar Supabase y la clave privada solo en el servidor para borrar archivos y cuentas autorizadas.
- `app/admin/usuarios/page.tsx` y `components/admin-users.tsx`: navegación separada, tabla, paginación y confirmación de borrado.

## Cómo comprobarlo y habilitarlo en Vercel

1. En el editor SQL de Supabase, aplica en este orden [el registro de usuarios](../supabase/migrations/2026122201_admin_users.sql) y [el alta de administradores](../supabase/migrations/2026122202_admin_grant_role.sql) (si el registro ya se aplicó, ejecuta solo la segunda). Se requiere la migración de perfiles. Después de verificar en desarrollo, aplica las migraciones pendientes en el proyecto que usa Vercel Production. Si la tabla no carga, comprueba primero que aplicaste el SQL en ese proyecto, y recarga el registro.
2. Solo para **eliminar cuentas**, añade `SUPABASE_SECRET_KEY` a las variables **de Production** en Vercel con una clave secreta del mismo proyecto de Supabase y vuelve a desplegar. No uses `NEXT_PUBLIC_` ni la clave publicable. En local, usa la clave de desarrollo en `.env.local`.
3. En `/admin/usuarios`, comprueba que una cuenta lectora no puede ver el registro. Con una cuenta administradora, concede el rol a una cuenta de prueba con correo confirmado y comprueba que puede entrar en el panel. Usa otra cuenta de prueba para comprobar que se puede cancelar el borrado y que al confirmar la cuenta desaparece de la tabla y no puede volver a iniciar sesión.
4. Para revertir el alta desde el panel, retira la función con `drop function public.admin_grant_role(uuid);`. Las cuentas que ya recibieron el rol lo mantienen. Para revertir también el registro, elimina `public.admin_list_users(integer)` y `public.admin_user_deletion_status(uuid)`.

## Pruebas

- `node --test tests/*.test.mjs` incluye pruebas de la API con Supabase simulado: autorización, paginación, falta de caché, protección de cuentas administradoras y orden de eliminación.
- `supabase/tests/admin_users.sql` verifica el permiso de administración y el acceso al registro con datos de prueba en una transacción que se revierte.
- Las pruebas de concesión verifican que un lector no puede subir su propio rol, que una cuenta sin confirmar no es elegible y que la cuenta promovida puede editar el catálogo y queda protegida frente al borrado desde el panel.
