# Registro y acceso de lectores

- Fecha: 2026-12-16
- Fase: 3 — Registro, sesión y permisos
- Rama: `feature/autenticacion`

## Cambios realizados

- El icono de perfil lleva a `/cuenta` para iniciar sesión o registrarse por correo y contraseña. El formulario de registro indica cómo confirmar el correo.
- Las cuentas lectoras y administradoras comparten la sesión de Supabase Auth. Una cuenta lectora ve «Mi cuenta»; solo una cuenta con permiso ve el acceso a **Admin**.
- Se conserva la autorización existente. El servidor de Supabase consulta `private.catalog_editors` mediante `can_edit_catalog()` y las políticas de la base de datos y Storage verifican cada escritura. El registro no añade roles ni modifica los editores existentes.

## Cómo comprobar el funcionamiento

1. Con las variables de `infinity-chapter-dev`, ejecuta `npm run dev`. Abre la portada en una ventana privada, pulsa el icono de perfil y elige **Crear cuenta**.
2. Usa un correo nuevo que puedas recibir, confirma el enlace y entra en `/cuenta`. Comprueba que se muestra **Cuenta lectora**, que al visitar `/admin` no se habilita el editor y que el catálogo público sigue visible.
3. Cierra sesión. Entra con una de las cuentas editoras existentes y comprueba que aparece **Admin** y se puede abrir el mismo catálogo compartido.

En Supabase, **Authentication → URL Configuration** debe permitir la URL de retorno (p. ej. `http://localhost:3000/cuenta` para la prueba local, y la URL exacta de la web publicada para el despliegue). El proyecto ya tiene habilitada la confirmación de correo. El servicio de correo predeterminado de Supabase solo envía a miembros de la organización; para probar con lectores externos se necesita configurar SMTP.

## Pruebas realizadas y resultados

- Lint, TypeScript y compilación correctos.
- En Chrome, con respuestas de prueba, se verificaron el registro, el aviso de confirmación, el acceso correcto e incorrecto, la sesión tras recargar, el cierre de sesión y la diferencia entre acceso lector y administrador.
- La prueba transaccional de permisos del catálogo pasó en `infinity-chapter-dev`. La comprobación de solo lectura confirmó que se mantienen las dos cuentas editoras.

## Limitaciones o tareas pendientes

- Falta comprobar la recepción de un correo real con un destinatario de prueba y la URL de retorno del entorno que se vaya a usar.
- El perfil editable y la recuperación de contraseña quedan para las siguientes tareas de autenticación.
