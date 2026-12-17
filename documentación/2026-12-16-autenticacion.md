# Registro y acceso de lectores

- Fecha: 2026-12-16
- Fase: 3 — Registro, sesión y permisos
- Rama: `feature/autenticacion`

## Cambios realizados

- El icono de perfil lleva a `/cuenta` para iniciar sesión o registrarse por correo y contraseña. El formulario de registro indica cómo confirmar el correo.
- El correo de confirmación de registro tiene una [plantilla HTML](../supabase/templates/confirm-signup.html) con la estética editorial de INFINITY-CHAPTER y el enlace de verificación de Supabase.
- El encabezado también muestra el botón **Iniciar sesión** cuando no hay una sesión activa. Se oculta al entrar y vuelve a aparecer al cerrar sesión.
- Las cuentas lectoras y administradoras comparten la sesión de Supabase Auth. Una cuenta lectora ve «Mi cuenta»; solo una cuenta con permiso ve el acceso a **Admin**.
- Se conserva la autorización existente. El servidor de Supabase consulta `private.catalog_editors` mediante `can_edit_catalog()` y las políticas de la base de datos y Storage verifican cada escritura. El registro no añade roles ni modifica los editores existentes.
- En `/cuenta`, **¿Olvidaste tu contraseña?** permite solicitar un código, verificarlo y elegir una contraseña nueva. Supabase Auth genera y valida el código y almacena la contraseña.

## Cómo comprobar el funcionamiento

1. Con las variables de `infinity-chapter-dev`, ejecuta `npm run dev`. Abre la portada en una ventana privada y comprueba que **Iniciar sesión** en el encabezado abre `/cuenta`. En el menú de perfil, elige **Crear cuenta**.
2. Usa un correo nuevo que puedas recibir, confirma el enlace y entra en `/cuenta`. Comprueba que se muestra **Cuenta lectora**, que desaparece el botón del encabezado, que al visitar `/admin` no se habilita el editor y que el catálogo público sigue visible.
3. Cierra sesión y comprueba que reaparece **Iniciar sesión** en el encabezado. Entra con una de las cuentas editoras existentes y verifica que aparece **Admin** y se puede abrir el mismo catálogo compartido.

En Supabase, **Authentication → URL Configuration** debe permitir la URL de retorno (p. ej. `http://localhost:3000/cuenta` para la prueba local, y la URL exacta de la web publicada para el despliegue). El proyecto ya tiene habilitada la confirmación de correo. El servicio de correo predeterminado de Supabase solo envía a miembros de la organización; para probar con lectores externos se necesita configurar SMTP.

### Activar el correo de confirmación de registro

1. Abre [Email Templates](https://supabase.com/dashboard/project/_/auth/templates) en el proyecto Supabase de desarrollo y selecciona **Confirm sign up**.
2. Pon `Confirma tu correo · INFINITY-CHAPTER` como asunto. Pega el contenido completo de [`supabase/templates/confirm-signup.html`](../supabase/templates/confirm-signup.html) en el cuerpo y guarda. Conserva `{{ .ConfirmationURL }}` en el botón: Supabase lo sustituye por el enlace único de confirmación.
3. Registra una cuenta con un correo nuevo de prueba. Abre el mensaje en móvil y escritorio, pulsa **Confirmar mi correo** y comprueba que vuelves a `/cuenta` en la URL de retorno autorizada.

Si Supabase no permite guardar la plantilla con el servicio de correo integrado, consulta los [requisitos de personalización de Supabase](https://supabase.com/docs/guides/auth/auth-email-templates#hosted-projects). El plan gratuito de proyectos creados desde el 3 de junio de 2026 no admite editar plantillas mientras se use ese servicio.

### Configurar y probar la recuperación de contraseña

En **Supabase → Authentication → Email Templates → Reset Password**, configura el mensaje para enviar `{{ .Token }}` (código de seis dígitos) en lugar de `{{ .ConfirmationURL }}`. Ejemplo de cuerpo:

```html
<h2>Recupera tu contraseña en INFINITY-CHAPTER</h2>
<p>Introduce este código en la pantalla de recuperación: <strong>{{ .Token }}</strong>.</p>
<p>Si no lo solicitaste, puedes ignorar este mensaje.</p>
```

Desde `/cuenta`, entra en **¿Olvidaste tu contraseña?**, indica el correo de una cuenta de prueba e introduce el código recibido. Guarda una contraseña nueva, cierra sesión y comprueba que puedes volver a entrar con ella. Prueba también un código incorrecto y dos contraseñas distintas.

## Pruebas realizadas y resultados

- Lint, TypeScript y compilación correctos.
- En Chrome, con respuestas de prueba, se verificaron el registro, el aviso de confirmación, el acceso correcto e incorrecto, la sesión tras recargar, el cierre de sesión y la diferencia entre acceso lector y administrador.
- En Chrome, con Supabase simulado, se comprobó que el botón del encabezado abre `/cuenta`, se oculta al iniciar sesión y al recargar con una sesión activa, y reaparece al cerrar sesión. También se revisó su diseño en móvil y escritorio.
- En Chrome, se revisó la plantilla de confirmación a 320, 390 y 1280 px y se comprobó que el botón abre el enlace de prueba con todos sus parámetros.
- En Chrome, con Supabase simulado, se probaron la solicitud del código, el límite de envíos, el rechazo de un código incorrecto, la confirmación de la nueva contraseña y el inicio de sesión posterior.
- La prueba transaccional de permisos del catálogo pasó en `infinity-chapter-dev`. La comprobación de solo lectura confirmó que se mantienen las dos cuentas editoras.

## Limitaciones o tareas pendientes

- Falta activar la plantilla de confirmación en Supabase y comprobar la recepción de un correo real con un destinatario de prueba y la URL de retorno del entorno que se vaya a usar.
- Queda pendiente configurar la plantilla de recuperación y comprobar la entrega de un código real. El perfil editable se abordará tras acordar los datos adicionales del perfil.
