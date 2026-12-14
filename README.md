# INFINITY-CHAPTER

Plataforma de descubrimiento de libros y comunidad lectora creada por Ana y Rubén. La primera versión incluye una portada con carrusel, búsqueda por título o autoría, filtros por género y recomendaciones. El catálogo y las puntuaciones son de demostración.

## Ejecutar en local

Requisitos: **Node.js 22 o 24** y **npm**. Esta versión no necesita variables de entorno ni una base de datos.

```bash
git clone https://github.com/PeterWalter02/INFINITY-CHAPTER.git
cd INFINITY-CHAPTER
npm ci
npm run dev
```

Abrir [http://localhost:3000](http://localhost:3000). Si ya tienes el repositorio clonado, basta con ejecutar los comandos de npm desde su carpeta.

## Comprobaciones

| Comando | Uso |
| --- | --- |
| `npm run lint` | Analiza el código con ESLint. |
| `npm run typecheck` | Genera los tipos de rutas y comprueba TypeScript. |
| `npm run build` | Genera la compilación de producción. |
| `npm run start` | Sirve la compilación en local después de `npm run build`. |

## Estructura

El proyecto usa Next.js con App Router, React, TypeScript y Tailwind CSS.

- `app/`: página principal, metadatos, fuentes y estilos globales.
- `components/`: navegación, carrusel, explorador de libros y otros componentes de la portada.
- `data/`: catálogo ficticio y contenido editorial local.
- `public/lecturas/`: fotografías y textura de la portada.
- [`documentación/`](documentación/): decisiones, comprobaciones y procedencia de recursos.

## Colaborar

Consulta [AGENTS.md](AGENTS.md) antes de hacer cambios. Trabaja en una rama independiente e integra mediante un Pull Request a `main` tras pasar las comprobaciones. Puedes solicitar una revisión si lo consideras útil.

- [Configuración inicial](documentación/2026-12-14-configuracion-inicial.md)
- [Rediseño editorial y créditos de las fotografías](documentación/2026-12-14-rediseno-editorial.md)
