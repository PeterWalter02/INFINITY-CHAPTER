# Registro de usuarios en administración

- Fecha: 2026-12-22
- Fase: Administración y autenticación
- Rama: `feature/registro-usuarios-admin`

## Objetivo y cambios

**Admin → Usuarios** (`/admin/usuarios`) muestra una tabla paginada de cuentas registradas: nombre de usuario (si existe), correo, fecha de alta, último inicio de sesión y rol. Las personas que navegan sin cuenta no aparecen. El último inicio de sesión es el que registra Supabase Auth; no se recogen visitas, direcciones IP ni actividad de navegación.

Un administrador puede eliminar una cuenta lectora tras confirmar. La API elimina las fotos del perfil desde Storage y después la cuenta desde Auth; el perfil SQL se elimina en cascada. Las cuentas administradoras están protegidas. Si falla Auth después de limpiar Storage, la cuenta sigue existiendo pero puede haber perdido su foto; se puede reintentar la eliminación. Borrar una cuenta impide nuevos inicios de sesión, pero un token ya emitido puede durar hasta su expiración.

## Decisiones técnicas y archivos

- `supabase/migrations/2026122201_admin_users.sql`: valida la sesión con el permiso de administración existente (`can_edit_catalog`) antes de devolver datos o autorizar la eliminación. No se crea una tabla de seguimiento ni se modifica el acceso a los perfiles.
- `app/api/admin/users/route.ts`: responde sin caché; usa la sesión del administrador para consultar Supabase y la clave privada solo en el servidor para borrar archivos y cuentas autorizadas.
- `app/admin/usuarios/page.tsx` y `components/admin-users.tsx`: navegación separada, tabla, paginación y confirmación de borrado.

## Cómo comprobarlo y habilitarlo en Vercel

1. Aplica la migración `2026122201_admin_users.sql` en el Supabase de desarrollo; requiere que ya exista la migración de perfiles. Después de verificar en desarrollo, aplica la misma migración en el proyecto de Supabase que usa Vercel Production. La migración solo crea funciones; para revertirla, se pueden retirar con `drop function public.admin_list_users(integer), public.admin_user_deletion_status(uuid);`.
2. En Vercel, añade `SUPABASE_SECRET_KEY` a las variables **de Production** con una clave secreta de servidor de ese mismo proyecto Supabase. No uses `NEXT_PUBLIC_` ni la clave publicable. En local, usa la clave de desarrollo en `.env.local`.
3. La versión que incluye la sección debe estar desplegada después de añadir la variable. Verifica en `/admin/usuarios` con una cuenta administradora y con una cuenta lectora. Comprueba con una cuenta de prueba que se puede cancelar el borrado, que al confirmar desaparece de la tabla y que ya no puede volver a iniciar sesión. No uses cuentas reales para probar la eliminación.

## Pruebas

- `node --test tests/*.test.mjs` incluye pruebas de la API con Supabase simulado: autorización, paginación, falta de caché, protección de cuentas administradoras y orden de eliminación.
- `supabase/tests/admin_users.sql` verifica el permiso de administración y el acceso al registro con datos de prueba en una transacción que se revierte.
- Pasaron lint, tipos, compilación, las 19 pruebas de Node y la prueba SQL en PostgreSQL 16 con un esquema local de prueba. Queda pendiente comprobar en producción el listado y el borrado de una cuenta de prueba tras activar la configuración.
