# Foro de Comunidad

- Fecha: 24 de diciembre de 2026
- Fase: 8 (Comunidad)
- Rama: `feature/foro-comunidad`

## Qué incluye

Desde **Comunidad → Abrir foro** se pueden leer hilos, filtrar por categoría y consultar respuestas. Para abrir hilos, responder o denunciar hay que iniciar sesión. El texto se muestra sin interpretar HTML y los cuerpos marcados como spoiler se pueden desplegar por separado. Los títulos deben escribirse sin spoilers.

Las cuentas con permiso de administración del catálogo tienen acceso a **Bandeja de moderación**. Pueden descartar denuncias, ocultar hilos o respuestas, restaurar publicaciones y cerrar o reabrir hilos. Ocultar un hilo oculta también sus respuestas en la vista pública. La bandeja no revela quién denunció la publicación.

## Activación y permisos

Aplica [`2026122402_community_forum.sql`](../supabase/migrations/2026122402_community_forum.sql) en desarrollo, con las migraciones de perfiles y permisos de catálogo ya aplicadas. El foro reutiliza Supabase Auth y la configuración actual del proyecto; no hay variables nuevas. En producción, confirma la aprobación y la posibilidad de recuperar la base antes de activar la migración. Mientras esté pendiente, la ruta del foro muestra un aviso y no permite publicar.

PostgreSQL verifica la cuenta y el permiso de moderación en cada escritura. Las tablas tienen RLS; la lectura pública solo incluye contenido visible y el nombre de usuario público, nunca el correo, los IDs de las cuentas ni las denuncias. Sin nombre de usuario se muestra «Lector/a». Las publicaciones conservan el nombre visible con el que se enviaron; eliminar una cuenta desvincula su identificador de las publicaciones.

Para reducir el spam, se permiten hasta tres hilos por diez minutos, cinco respuestas por minuto y diez denuncias por hora y cuenta. Una cuenta solo puede denunciar cada publicación una vez. Los límites también se aplican si se envían varias solicitudes a la vez.

La migración es aditiva y se ejecuta en una transacción. Si se necesita retirar la versión tras habilitarla, se puede revertir el despliegue web y deshabilitar temporalmente los accesos del foro en la base sin borrar conversaciones ni denuncias. El historial y el contenido se conservan para reactivar o recuperar el servicio.

## Verificación

1. Abre `/comunidad/foro` sin sesión y comprueba que puedes leer, pero no publicar. Con una cuenta lectora, crea un hilo y escribe una respuesta marcada como spoiler.
2. Denuncia la respuesta, entra con una cuenta moderadora y ocúltala desde la bandeja. Comprueba en otra sesión que desaparece, y que reaparece al restaurarla. Cierra el hilo y comprueba que ya no admite respuestas.
3. Ejecuta las comprobaciones del repositorio y [`community_forum.sql`](../supabase/tests/community_forum.sql) con el propietario de una base de pruebas. Los datos de la prueba se revierten al finalizar.
