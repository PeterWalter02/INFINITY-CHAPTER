# Perfil editable del lector

- Fecha: 2026-12-19
- Fase: 3 — Registro, acceso y perfil
- Rama: `feature/perfil-usuario-ui`
- Integrado también en `feature/completar-libros-automaticamente`.

## Objetivo

Permitir que una persona con sesión cambie su nombre de usuario y su foto de perfil desde `/cuenta`, ver el avatar guardado al volver a entrar y mostrar una imagen o inicial por defecto cuando todavía no haya subido una foto. La foto debe poderse elegir desde ordenador o móvil.

## Cambios realizados

- El panel de sesión de `/cuenta` incorpora una tarjeta de perfil con avatar, nombre, correo y un formulario para guardar nombre de usuario y foto.
- El botón de perfil de la cabecera muestra la foto guardada y se actualiza al guardar desde `/cuenta`, sin recargar la página. Si no hay foto o no se puede mostrar, aparece el icono de perfil.
- La foto se valida como JPG, PNG o WebP de hasta 5 MB y se comprueba que el archivo se pueda abrir como imagen antes de subirlo.
- El nombre de usuario se normaliza en el cliente y se limita de 3 a 24 caracteres con letras, números, puntos, guiones y guiones bajos.
- Se añade `data/user-profile.ts` para cargar el perfil, construir la URL pública del avatar y guardar perfil y foto en Supabase.
- La foto se sube a un bucket público `profile-avatars` usando una ruta formada por el id del usuario y un nombre único. El perfil guarda esa ruta en la nueva tabla `public.profiles`.
- Si se cambia la foto, primero se guarda la nueva y luego se retira la anterior; si falla el guardado, se intenta borrar el archivo nuevo para no dejar basura.
- El diseño usa los tokens visuales existentes de INFINITY-CHAPTER: papel, verde bosque, salvia, tipografía editorial y componentes redondeados. La tarjeta se adapta a móvil y escritorio.

## Decisiones técnicas y motivos

- Se reutiliza Supabase Auth tal cual: no se toca el registro, el inicio de sesión, la recuperación ni los permisos de administración. El perfil se vincula a `auth.users` por `user_id`.
- Se crea una tabla nueva en vez de guardar el nombre y la foto en metadatos de Auth para poder imponer restricciones y permisos propios.
- La tabla `public.profiles` tiene RLS: cada usuario solo puede ver, insertar y actualizar su fila. No se concede acceso a `anon` ni borrado al cliente.
- El bucket de avatares es público para poder mostrar la imagen sin credenciales, pero las operaciones de subida, modificación y borrado en Storage exigen sesión y que la ruta empiece por el id del usuario autenticado.
- La imagen por defecto es una inicial sobre fondo verde; no se usa una foto ficticia ni se inventa una licencia.
- La cabecera y el editor comparten el perfil de la cuenta activa mediante `AuthProvider`. Solo se publica la nueva foto en la cabecera cuando el guardado termina correctamente.
- No se han añadido dependencias nuevas.

## Archivos relevantes

- `components/profile-editor.tsx`: formulario, vista previa y estados de carga, error y guardado.
- `components/auth-provider.tsx`: carga el perfil para la sesión activa y comparte los cambios guardados.
- `components/header.tsx` y `components/site.css`: foto o icono de perfil en la cabecera.
- `components/reader-account.tsx`: muestra el editor cuando hay sesión y mantiene el formulario de acceso/registro cuando no la hay.
- `components/account.css`: estilos de la tarjeta de perfil y del selector de imagen.
- `data/user-profile.ts`: acceso a Supabase para perfiles y avatares.
- `supabase/migrations/2026121903_user_profiles.sql`: tabla, permisos RLS, bucket de Storage y políticas.

## Cómo comprobar el funcionamiento

1. Si aún no está aplicada, ejecuta la migración `supabase/migrations/2026121903_user_profiles.sql` en el proyecto de Supabase de desarrollo.
2. Con las variables de `infinity-chapter-dev` en `.env.local`, ejecuta `npm run dev` y abre `http://localhost:3000/cuenta`.
3. Inicia sesión con una cuenta de prueba. Comprueba que aparece la tarjeta de perfil con la inicial por defecto y el correo de la cuenta.
4. Escribe un nombre de usuario de 3 a 24 caracteres y elige una JPG, PNG o WebP desde el ordenador. Pulsa **Guardar cambios** y comprueba que aparece la foto y el mensaje de confirmación.
5. Recarga la página, cierra sesión y vuelve a entrar. Comprueba que el nombre y la foto siguen guardados.
6. Elige otra foto. Comprueba que la cabecera conserva la foto anterior hasta pulsar **Guardar cambios** y que se actualiza sin recargar cuando termina el guardado.
7. Prueba un nombre de dos caracteres, uno con símbolos no permitidos y una imagen superior a 5 MB. Comprueba que aparecen mensajes de error claros.
8. En móvil, abre `/cuenta` y comprueba que el selector permite elegir una foto desde la galería o la cámara del dispositivo y que la tarjeta se ve correctamente.
9. Comprueba que una cuenta lectora sigue sin ver **Admin** y que una cuenta administradora conserva el acceso al panel.
10. Vuelve al inicio y comprueba que la cabecera conserva la foto. Cierra sesión y comprueba que reaparece el icono de perfil.

## Pruebas realizadas y resultados

- `npm run lint`: correcto, sin errores ni advertencias.
- `npm run typecheck`: correcto.
- `npm run build`: correcto; `/cuenta` se genera como ruta dinámica.
- `npm run start` + petición a `http://localhost:3000/cuenta`: HTTP 200 y contenido de la página de cuenta presente.
- No se pudo probar el guardado real contra Supabase ni la subida desde un dispositivo móvil porque la migración todavía no está aplicada al proyecto de desarrollo y no hay navegador móvil en este entorno.
- Tras incorporar el avatar en la cabecera volvieron a pasar `npm run lint`, `npm run typecheck` y `npm run build`. La comprobación de la foto en la cabecera con una sesión real queda pendiente.
- En la rama de completar libros se verificó en Chrome con Supabase simulado: edición del nombre, cambio de foto en la cabecera solo después de guardar, persistencia al recargar, cierre de sesión y funcionamiento del guardado parcial de libros.

## Limitaciones o tareas pendientes

- Aplicar la migración en Supabase antes de probar el guardado real de nombre y avatar.
- Comprobar con una cuenta real que la foto persiste tras cerrar sesión y volver a entrar.
- Revisar visualmente el perfil autenticado en móvil y escritorio con Supabase configurado.
