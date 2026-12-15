# INFINITY-CHAPTER

Plataforma de descubrimiento de libros y comunidad lectora creada por Ana y Rubén. Incluye una portada con carrusel, búsqueda por título o autoría, filtros por género y recomendaciones. El catálogo inicial reúne diez obras publicadas con portadas ilustradas propias.

## Ejecutar en local

Requisitos: **Node.js 22 o 24** y **npm**. Esta versión no necesita variables de entorno ni una base de datos.

```bash
git clone https://github.com/PeterWalter02/INFINITY-CHAPTER.git
cd INFINITY-CHAPTER
npm ci
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000). Si ya tienes el repositorio clonado, basta con ejecutar los comandos de npm desde su carpeta.

## Administrar el catálogo local

En la cabecera, entra en **Admin** ([`/admin`](http://localhost:3000/admin)). Filtra por género para encontrar un libro o pulsa **Nuevo libro**. Puedes editar sus datos y cargar una portada JPG, PNG o WebP de hasta 5 MB. La vista previa muestra la imagen dentro de la base de color; si la quitas, vuelve el diseño ilustrado.

Pulsa **Guardar libro** para ver el cambio en el catálogo. En esta etapa el panel no requiere login: los cambios se conservan al recargar, pero solo en el navegador y la dirección desde los que los hiciste.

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
- `data/`: catálogo inicial y contenido editorial local.
- `public/lecturas/`: fotografías y textura de la portada.
- [`documentación/`](documentación/): decisiones, comprobaciones y procedencia de recursos.

## Colaborar

Consulta [AGENTS.md](AGENTS.md) antes de hacer cambios. Trabaja en una rama independiente e integra mediante un Pull Request a `main` tras pasar las comprobaciones. Puedes solicitar una revisión si lo consideras útil.

- [Configuración inicial](documentación/2026-12-14-configuracion-inicial.md)
- [Rediseño editorial y créditos de las fotografías](documentación/2026-12-14-rediseno-editorial.md)
- [Administración local del catálogo](documentación/2026-12-15-admin-local.md)
