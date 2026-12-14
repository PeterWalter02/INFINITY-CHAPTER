# AGENTS.md — INFINITY-CHAPTER

## 1. Contexto y objetivo

Este proyecto es una plataforma web de descubrimiento de libros y comunidad lectora desarrollada conjuntamente por Ana y Rubén. Su nombre definitivo es INFINITY-CHAPTER. La identidad visual inicial se delega al agente como propuesta revisable.

La aplicación permitirá descubrir libros de cualquier temática, consultar información, organizar lecturas, escribir reseñas y participar en una comunidad. El objetivo es construir una aplicación moderna, accesible, mantenible y ampliable de manera progresiva.

### Estado inicial

- Existe un repositorio compartido en GitHub conectado a Vercel.
- El repositorio está completamente vacío: no existe código de aplicación, estructura de carpetas ni dependencias instaladas.
- El nombre aprobado es INFINITY-CHAPTER; usar infinity-chapter como identificador técnico.
- No existe identidad visual: logo, colores, tipografías, estilo y maquetas están pendientes.
- No se ha iniciado todavía el desarrollo de la aplicación.
- No se debe asumir que existen dependencias, base de datos, diseños o configuraciones adicionales. Comprobar el repositorio antes de actuar.
- La primera tarea descrita en el apartado 9 autoriza la instalación mínima y el desarrollo de la página principal, cuando se solicite comenzar. No autoriza otras fases.

## 2. Tecnologías aprobadas

- Next.js con React: interfaz y lógica de servidor cuando sea necesaria.
- Supabase: PostgreSQL, autenticación, almacenamiento y, en fases posteriores, tiempo real.
- Git y GitHub: control de versiones y colaboración.
- Vercel: despliegue conectado al repositorio.
- Tailwind CSS y TypeScript: estilos y tipado aprobados.

Comprobar versiones compatibles antes de instalar; no volver a pedir aprobación del stack acordado. Preferir versiones estables y compatibles. No añadir otro framework, ORM, biblioteca de componentes o servicio externo sin justificar su necesidad y obtener aprobación. No duplicar servicios que ya resuelvan Next.js o Supabase.

## 3. Alcance funcional completo

### Catálogo público

- Página principal con navegación, buscador y secciones de libros por género.
- Catálogo de cualquier temática y búsqueda por título y autoría.
- Ficha individual con título, autoría, géneros, sinopsis, portada y enlaces externos relevantes.
- Imágenes y vídeos cuando estén disponibles y se disponga de permiso para utilizarlos.
- Novedades editoriales de 2027 organizadas por estaciones; diseñar los datos para admitir años posteriores. Diferenciar fechas confirmadas de provisionales.

### Usuarios y autenticación

- Registro, inicio y cierre de sesión.
- Recuperación de contraseña mediante código enviado al correo electrónico, utilizando mecanismos compatibles y seguros de Supabase Auth. Verificar el flujo antes de implementarlo.
- Perfil editable con nombre de usuario, foto y otros datos acordados. Asignar una imagen predeterminada.
- Roles de usuario y administrador. El registro público nunca otorgará permisos administrativos.

### Biblioteca personal

- Tres estanterías predeterminadas: Leídos, Leyendo y Para leer.
- Estanterías personalizadas en una fase posterior.
- Estanterías visuales e interactivas con ordenación por género, tamaño y, si se aprueba, arrastrar y soltar. Ofrecer alternativas accesibles mediante teclado. No inventar dimensiones físicas de libros que no se conozcan.
- Puntuaciones y reseñas de libros leídos. Acordar escala de puntuación y reglas de edición antes de implementarlas.
- Retos de lectura por año, con objetivo configurable (por ejemplo, 50 libros en 2027), progreso y criterios claros de contabilización.

### Administración

- Panel restringido a administradores autorizados.
- Alta, modificación y eliminación de libros.
- Gestión de géneros, autoría y metadatos cuando corresponda.
- Importación posterior mediante CSV o Excel: previsualización, validación de columnas, detección de duplicados, informe de errores y confirmación antes de guardar. Permitir corregir registros importados.

### Comunidad

- Foro con publicaciones y respuestas.
- Chat en vivo mediante mecanismos de tiempo real cuando llegue su fase.
- Normas de convivencia, denuncia de contenido, moderación y protección frente a spam antes de publicar estas funcionalidades.

## 4. Hoja de ruta

Esta hoja de ruta describe el destino del proyecto, no una orden de ejecución. Solo desarrollar la fase o tarea expresamente solicitada.

| Fase | Objetivo | Resultado esperado |
| --- | --- | --- |
| 0A | Planificación | Tecnologías aprobadas y tareas repartidas |
| 0B | Inicialización técnica | Entorno mínimo y comprobación del despliegue |
| 0C | Identidad visual | Propuesta visual inicial revisable |
| 1 | Página principal | Header, hero con carrusel, footer, navegación, buscador, tarjetas y diseño responsive con datos de prueba identificados |
| 2 | Catálogo | Supabase, modelo de datos, fichas y búsqueda real por título y autoría |
| 3 | Autenticación | Registro, acceso, recuperación, perfiles y roles seguros |
| 4 | Biblioteca | Estanterías predeterminadas, puntuaciones y reseñas |
| 5 | Administración | Gestión segura del catálogo |
| 6 | MVP | Pruebas, seguridad, accesibilidad y despliegue validado |
| 7 | Ampliación | Estanterías personalizadas e interactivas, novedades, retos, vídeos e importación |
| 8 | Comunidad | Foro, chat y moderación |

En la primera tarea, completar 0B, 0C y 1 en ese orden. El agente puede elegir una identidad visual inicial y aplicarla sin esperar otra aprobación; será revisable por ambos desarrolladores.

### Criterio de éxito del MVP

Una persona puede entrar en la web publicada, registrarse, buscar un libro, consultar su ficha, guardarlo en Para leer, actualizar su estado de lectura y puntuarlo o reseñarlo cuando lo termine. Un administrador autorizado puede gestionar el catálogo. Un usuario normal no puede realizar operaciones administrativas.

No incluir foro, chat, retos, importación masiva ni estanterías avanzadas como requisitos del MVP.

## 5. Forma de trabajar del agente

### Antes de programar

1. Leer este archivo y la documentación relevante.
2. Inspeccionar el repositorio, archivos existentes, rama actual y cambios locales.
3. Identificar qué solicita exactamente el desarrollador y a qué fase pertenece.
4. Buscar componentes o funciones reutilizables.
5. Explicar brevemente el plan, los archivos afectados y las decisiones necesarias.
6. Esperar aprobación cuando haya decisiones relevantes, cambios de arquitectura, instalaciones, operaciones destructivas o cambios fuera del alcance solicitado. Para una tarea concreta ya autorizada, proceder dentro de su alcance.

### Durante la implementación

- Resolver únicamente la tarea solicitada.
- Priorizar soluciones sencillas antes que abstracciones complejas.
- No crear páginas, rutas, tablas, componentes o archivos vacíos para funcionalidades futuras.
- No generar estructuras de carpetas masivas por anticipado.
- No modificar archivos ajenos a la tarea ni sobrescribir cambios de los desarrolladores.
- Mantener componentes pequeños y reutilizables, separando responsabilidades cuando exista una necesidad real.
- Usar nombres claros y coherentes con el código existente. Acordar el idioma de identificadores antes de establecer una convención nueva.
- Añadir comentarios donde expliquen decisiones o lógica no evidente, sin comentar cada línea innecesariamente.
- No presentar datos ficticios como reales. Identificar los datos de prueba y mantenerlos separados de los datos de producción.
- No utilizar código innecesariamente avanzado si una solución sencilla resulta suficiente.

### Al finalizar

- Revisar los cambios y ejecutar las comprobaciones disponibles: lint, tipos, pruebas y compilación según corresponda.
- Comprobar los flujos afectados y sus estados de carga, error y vacío.
- No afirmar que una prueba ha pasado si no se ha ejecutado. Indicar bloqueos y comprobaciones pendientes.
- Documentar el cambio si es relevante, según el apartado 8.
- Resumir qué se hizo, qué archivos cambiaron, cómo comprobarlo y qué queda pendiente.
- Detenerse al completar la tarea. No iniciar automáticamente la siguiente fase.

## 6. Colaboración con GitHub y Vercel

- Mantener `main` estable y apta para desplegar.
- Crear una GitHub Issue por funcionalidad relevante, con objetivo, responsable y criterios de aceptación. No crear issues ni asignarlas sin autorización.
- Trabajar en ramas independientes a partir de una base actualizada. Ejemplos: `feature/home`, `feature/catalogo`, `fix/buscador` y `docs/arquitectura`.
- Revisar `git status` antes de editar. Si hay cambios locales ajenos o conflictos, no descartarlos; consultar antes de continuar cuando afecten a la tarea.
- Evitar que ambos desarrolladores modifiquen simultáneamente los mismos archivos cuando sea posible.
- Realizar commits pequeños y descriptivos, por ejemplo `feat: añadir tarjetas de libros`.
- Integrar mediante Pull Request con comprobaciones satisfactorias. La revisión del otro desarrollador es opcional, salvo que GitHub la exija para la rama de destino.
- No hacer push, commits, merge, despliegues manuales ni cambios en la configuración remota sin autorización. Nunca hacer push directo a `main`, force push ni descartar cambios ajenos.
- Aprovechar los despliegues de previsualización de Vercel si están habilitados. Confirmar que `main` es la rama de producción antes de depender de su despliegue automático.
- No conectar previsualizaciones a datos sensibles de producción sin una decisión explícita.
- Mantener las migraciones de base de datos versionadas y coordinadas. No aplicar migraciones destructivas o de producción sin aprobación y plan de recuperación.

## 7. Diseño, arquitectura y calidad

### Identidad visual

- El nombre INFINITY-CHAPTER está aprobado. Investigar referencias de diseño editorial y plataformas lectoras; proponer y aplicar una paleta, tipografías y marca tipográfica provisional propias. No copiar diseños ni presentar la propuesta como definitiva.
- Si se solicita un prototipo antes de definir la marca, utilizar un estilo provisional claramente identificado.
- Buscar una estética moderna, acogedora y relacionada con la lectura, evitando copiar directamente otras plataformas.
- Mantener consistencia en tarjetas, botones, formularios, espaciado y navegación.
- Diseñar para móvil, tablet y escritorio. Garantizar contraste, etiquetas de formularios, navegación por teclado, foco visible y textos alternativos.
- La página principal será la primera interfaz y se desarrollará inmediatamente después de la preparación técnica y la propuesta visual.

### Arquitectura

- Con Next.js, preferir App Router y convenciones del framework.
- Utilizar componentes de servidor cuando sean adecuados y componentes de cliente cuando necesiten estado, eventos o APIs del navegador.
- Separar interfaz, acceso a datos y reglas de negocio cuando sea útil, sin crear capas innecesarias.
- Establecer una estructura mínima tras revisar el repositorio; ampliarla solo cuando sea necesario.
- Mantener el modelo de datos preparado para relaciones entre libros, autores, géneros, perfiles, estanterías y reseñas, pero crear únicamente las tablas necesarias para la fase activa.
- Definir restricciones, relaciones, índices y reglas de integridad conforme se implementen las funcionalidades.

### Seguridad y privacidad

- Utilizar Supabase Auth para gestionar credenciales; no almacenar contraseñas propias en tablas públicas.
- Configurar Row Level Security (RLS) y políticas de acceso en tablas expuestas antes de habilitar operaciones reales.
- Validar permisos administrativos en el servidor y en las políticas de base de datos. Ocultar un botón no es una medida de autorización.
- Los usuarios solo pueden modificar sus propios datos, estanterías y reseñas, salvo permisos administrativos explícitos y justificados.
- No permitir que un usuario modifique su propio rol para convertirse en administrador.
- Validar entradas en el servidor, archivos subidos, tipos y tamaños; aplicar límites razonables contra abuso.
- No publicar secretos, claves privadas, tokens, contraseñas ni datos personales en GitHub, documentación o logs.
- Utilizar variables de entorno. Mantener un `.env.example` sin valores secretos cuando se necesite. Las claves privilegiadas de Supabase nunca deben llegar al navegador.
- No inventar credenciales ni modificar configuraciones de servicios externos sin autorización.
- Respetar la privacidad, la normativa aplicable y los derechos de autor de portadas, sinopsis y otros materiales. No extraer catálogos de terceros sin comprobar sus condiciones de uso.

## 8. Documentación del proyecto

Crear la carpeta `documentación/` cuando se realice la primera tarea que merezca documentación. No crear documentos vacíos anticipadamente.

Documentar cada tarea significativa una vez finalizada, usando archivos Markdown. Mantener un historial cronológico mediante nombres como `AAAA-MM-DD-configuracion-inicial.md`, `AAAA-MM-DD-modelo-datos.md` o `AAAA-MM-DD-autenticacion.md`.

### Qué documentar

- Configuración inicial y dependencias importantes.
- Decisiones de arquitectura y cambios relevantes de estructura.
- Modelo de datos, migraciones y políticas de seguridad.
- Funcionalidades completas y flujos relevantes.
- Integraciones externas, despliegue y problemas técnicos importantes resueltos.

### Qué no documentar por separado

- Cambios de una imagen, color, margen o texto aislado.
- Correcciones tipográficas o pequeños ajustes de estilo.
- Cada commit o modificación menor.
- Información redundante que ya esté documentada y no haya cambiado.

### Plantilla de documentación

```markdown
# Título de la tarea

- Fecha:
- Fase:
- Issue o rama (si existe):

## Objetivo

## Cambios realizados

## Decisiones técnicas y motivos

## Archivos relevantes

## Cómo comprobar el funcionamiento

## Pruebas realizadas y resultados

## Limitaciones o tareas pendientes
```

Actualizar la documentación existente cuando sea más útil que duplicarla. No incluir secretos ni datos personales.

## 9. Primera tarea: inicialización, identidad visual y página principal

Al recibir la orden de comenzar, ejecutar las siguientes etapas consecutivamente sin esperar aprobaciones intermedias dentro de este alcance. Explicar brevemente el plan y proceder.

### A. Preparación técnica

- Revisar el repositorio, estado de Git y herramientas disponibles. Si no hay commits, preparar el trabajo local sin publicar ni crear historial remoto sin permiso.
- Inicializar Next.js con App Router, React, TypeScript, Tailwind CSS y ESLint en la raíz existente, preservando AGENTS.md y cualquier archivo existente. Usar npm salvo que exista otro gestor establecido. Comprobar la versión de Node y la compatibilidad de las dependencias.
- Utilizar la configuración de Tailwind correspondiente a la versión instalada; no duplicar instalaciones ni aplicar instrucciones obsoletas. Mantener el lockfile y un .gitignore adecuado.
- Comprobar que la aplicación arranca antes de continuar. No instalar Supabase, librerías de carrusel u otras dependencias que todavía no sean necesarias. No crear páginas ni carpetas futuras.

### B. Identidad visual

- Investigar referencias visuales de comunidades lectoras, librerías digitales y diseño editorial si hay acceso a internet. Si no lo hay, comunicarlo y elaborar una propuesta original sin fingir investigación.
- Elegir una dirección visual moderna, literaria, reconocible y acogedora. Dar protagonismo a las portadas, equilibrar tipografía editorial y legibilidad, y evitar plantillas genéricas.
- Definir colores, tipografías, espaciado y estilos reutilizables mediante variables o tokens compatibles con Tailwind. Crear una marca tipográfica provisional con el nombre aprobado; un logo definitivo no es obligatorio.
- Aplicar la propuesta directamente a la página principal. Documentar las decisiones para que Ana y Rubén puedan revisarlas.
- Utilizar imágenes propias, autorizadas o con licencia compatible; registrar procedencia cuando corresponda. Si no hay imágenes disponibles, usar recursos provisionales locales claramente identificados. No inventar licencias.

### C. Página principal

- Crear únicamente la ruta de inicio `/`, en español, con componentes reutilizables y estructura responsive.
- Header: nombre o marca, navegación (Inicio, Explorar, Novedades, Comunidad, Mi biblioteca), buscador y acceso visual al perfil o inicio de sesión. Menú móvil accesible.
- Hero: carrusel central de imágenes literarias, portadas o composiciones de libros con textos y llamadas a la acción. Incluir al menos tres diapositivas, avance automático moderado, flechas, indicadores y control de pausa. Permitir teclado, respetar movimiento reducido y mantener contraste legible.
- Buscador: filtrado local sencillo por título y autor sobre datos de prueba, sin backend. Mostrar un estado sin resultados.
- Géneros: sección para descubrir y filtrar libros por categorías; tarjetas reutilizables con portada, título y autor. Añadir secciones de destacados y recomendaciones si aportan valor visual.
- Footer: marca y navegación útil. Las funcionalidades futuras deben aparecer claramente como pendientes si se muestran; no crear enlaces rotos, rutas vacías ni simular autenticación real.
- Mantener datos de prueba separados, sin inventar puntuaciones reales ni fechas de lanzamientos confirmadas. No conectar Supabase todavía.

### D. Verificación y cierre

- Comprobar compilación, lint y tipos con los comandos compatibles con las versiones instaladas. Revisar la interfaz en tamaños móvil y escritorio si las herramientas lo permiten; informar de lo que no se pudo verificar.
- Crear documentación significativa en `documentación/` sobre inicialización e identidad visual/página principal, incluyendo decisiones, comandos y resultados reales.
- Resumir archivos, instrucciones para arrancar localmente y pendientes. No hacer commit, push ni despliegue remoto sin autorización. No afirmar que Vercel funciona si no se ha verificado.
- Detenerse al terminar esta primera página. No desarrollar login, registro, fichas, administración, estanterías, retos, foro, chat, importación ni base de datos en esta tarea.

## 10. Regla final

El agente es un colaborador técnico, no el propietario del proyecto. Las decisiones de producto corresponden a Ana y Rubén. Ante instrucciones contradictorias, cambios de alcance o decisiones importantes no acordadas, pedir aclaración antes de actuar. Mantener este archivo actualizado únicamente cuando los desarrolladores aprueben cambios en las reglas o el alcance del proyecto.
