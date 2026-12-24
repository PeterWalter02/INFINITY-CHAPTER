# INFINITY-CHAPTER

Plataforma de descubrimiento de libros y comunidad lectora creada por Ana y Rubén. Incluye una portada con carrusel, búsqueda por título o autoría, filtros por género y recomendaciones. El catálogo inicial reúne diez obras publicadas con portadas ilustradas propias.

## Ejecutar en local

Requisitos: **Node.js 22 o 24**, **npm** y acceso al proyecto de desarrollo de Supabase.

```bash
git clone https://github.com/PeterWalter02/INFINITY-CHAPTER.git
cd INFINITY-CHAPTER
npm ci
```

Copia `.env.example` a `.env.local` y rellena `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` con la URL y la clave **publicable** del mismo proyecto de Supabase. Si ya tienes el repositorio clonado, puedes hacer estos pasos desde su carpeta. Ejecuta `npm run dev` y abre [http://localhost:3000](http://localhost:3000).

## Administrar el catálogo compartido

En la cabecera, entra en **Admin** ([`/admin`](http://localhost:3000/admin)) e inicia sesión con una cuenta de la aplicación autorizada para editar. Si aún no tienes una, sigue los [pasos de alta de editores](documentación/2026-12-16-catalogo-compartido.md#dar-acceso-al-panel-de-la-web).

Pulsa **Nuevo libro** o elige uno existente. Puedes cargar una portada JPG, PNG o WebP de hasta 5 MB. Al pulsar **Guardar libro**, la ficha y su portada se guardan en Supabase y aparecen en los demás navegadores al volver a la pestaña o recargar la web.

Desde **Admin** también puedes editar sinopsis, puntuación, fuente y enlaces de **Dónde leer**. Para habilitar las fichas públicas, aplica primero la [migración de fichas](documentación/2026-12-17-fichas-publicas.md).

Para quitar una ficha del catálogo compartido, selecciona el libro, pulsa **Eliminar libro** y confirma. El botón y el verde salvia claro de Fantasía requieren aplicar las [migraciones del catálogo](documentación/2026-12-16-catalogo-compartido.md#eliminar-libros-y-color-de-fantasía) en Supabase.

## Acceder como lector

Desde el icono de perfil de la cabecera puedes crear una cuenta o iniciar sesión. Tras registrarte, confirma tu correo antes de entrar. Si olvidas tu contraseña, solicita un código desde **¿Olvidaste tu contraseña?**. La cuenta de lector no da acceso a editar el catálogo. Consulta la [guía de autenticación](documentación/2026-12-16-autenticacion.md) para configurar los correos de confirmación y recuperación.

## Administrar usuarios registrados

En **Admin → Usuarios** (`/admin/usuarios`) puedes consultar las cuentas, su fecha de registro y su último inicio de sesión, y eliminar cuentas lectoras tras confirmar. Para habilitar la sección en local o en Vercel, sigue la [guía del registro de usuarios](documentación/2026-12-22-registro-usuarios-admin.md).

## Mi biblioteca

Inicia sesión y guarda un libro desde su ficha. En **Mi biblioteca** puedes organizar tus lecturas en **Para leer**, **Leyendo** y **Leídos**. Consulta los [pasos de activación en Supabase](documentación/2026-12-22-mi-biblioteca.md).

## Recomendado para ti

Con sesión iniciada, la portada muestra **Recomendado para ti** a partir de las valoraciones de tu biblioteca y de gustos agregados de otras lectoras y lectores, sin revelar quién puntuó cada libro. Para activarla, aplica la [migración de recomendaciones](documentación/2026-12-24-recomendaciones-lectoras.md) en Supabase.

## Novedades editoriales

En **Novedades** (`/novedades`) puedes consultar lanzamientos recientes en español y abrir sus fichas. Para editar la selección, abre **Admin → Libros** y guarda la **Fecha para Novedades** en la ficha. Consulta la [guía de activación en Supabase](documentación/2026-12-23-novedades-editoriales.md).

## Foro de Comunidad

En **Comunidad → Abrir foro** se pueden leer hilos sin cuenta y, al iniciar sesión, publicar, responder y denunciar. La [guía del foro](documentación/2026-12-24-foro-comunidad.md) explica cómo activar Supabase y probar la moderación.

## Comprobaciones

| Comando | Uso |
| --- | --- |
| `npm run lint` | Analiza el código con ESLint. |
| `npm run typecheck` | Genera los tipos de rutas y comprueba TypeScript. |
| `npm run build` | Genera la compilación de producción. |
| `npm run start` | Sirve la compilación en local después de `npm run build`. |

## Estructura

El proyecto usa Next.js con App Router, React, TypeScript y Tailwind CSS.

- `app/`: página principal, panel de administración, metadatos, fuentes y estilos globales.
- `components/`: navegación, carrusel, explorador de libros y otros componentes de la portada.
- `data/`: géneros, contenido editorial y acceso al catálogo de Supabase.
- `supabase/`: migraciones de la base de datos y libros iniciales.
- `public/lecturas/`: fotografías y textura de la portada.
- [`documentación/`](documentación/): decisiones, comprobaciones y procedencia de recursos.

## Colaborar

Consulta [AGENTS.md](AGENTS.md) antes de hacer cambios. Trabaja en una rama independiente e integra mediante un Pull Request a `main` tras pasar las comprobaciones. Puedes solicitar una revisión si lo consideras útil.

- [Configuración inicial](documentación/2026-12-14-configuracion-inicial.md)
- [Rediseño editorial y créditos de las fotografías](documentación/2026-12-14-rediseno-editorial.md)
- [Administración local del catálogo (etapa anterior)](documentación/2026-12-15-admin-local.md)
- [Catálogo compartido con Supabase](documentación/2026-12-16-catalogo-compartido.md)
- [Fichas públicas y enlaces de lectura](documentación/2026-12-17-fichas-publicas.md)
