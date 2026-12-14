# Configuración inicial

- Fecha: 2026-12-14
- Fase: 0B
- Rama: `feature/initial-homepage`

## Objetivo

Preparar el repositorio y un entorno reproducible para desarrollar la página principal.

## Cambios realizados

El remoto `origin` apunta a `https://github.com/PeterWalter02/INFINITY-CHAPTER.git`. La rama de trabajo parte de `origin/main` (`a67324f`), cuyo contenido inicial era `README.md`. Se incorporó el clon a la carpeta existente, preservando el `README.md` del remoto y el `AGENTS.md` local, que no estaba versionado en GitHub al comenzar.

Se configuraron npm con lockfile, App Router, TypeScript estricto, Tailwind CSS 4 vía PostCSS y ESLint con las reglas de Next.js, Core Web Vitals y TypeScript.

## Decisiones técnicas y motivos

| Dependencias directas | Versión | Motivo |
| --- | --- | --- |
| `next` | 16.5.1 | App Router, prerenderizado, gestión de fuentes e imágenes |
| `react`, `react-dom` | 19.3.1 | Componentes y renderizado de la interfaz |
| `typescript` | 6.0.3 | Comprobación estática con el rango admitido por `eslint-config-next` |
| `@types/node`, `@types/react`, `@types/react-dom` | 22.20.8 / 19.3.3 / 19.3.0 | Tipos para Node 22 y React 19 |
| `tailwindcss`, `@tailwindcss/postcss`, `postcss` | 4.3.5 / 4.3.5 / 8.5.35 | Utilidades y tokens de diseño con la configuración CSS de Tailwind 4 |
| `eslint`, `eslint-config-next` | 9.39.5 / 16.5.1 | Análisis de código mediante `eslint.config.mjs` |

- Node 22 o 24; entorno comprobado con Node 22.19.0 y npm 10.9.3.
- ESLint 9 evita incompatibilidades declaradas por varios complementos de la configuración de Next.js con ESLint 10. npm marca la rama 9 como fuera de soporte: revisar la actualización cuando los complementos admitan la rama 10.
- Se fijó la raíz de Turbopack para que no tenga en cuenta un lockfile externo a la carpeta del proyecto. Se desactivó la inserción de instrucciones automáticas de Next.js en `AGENTS.md` para conservar las reglas acordadas.

## Archivos relevantes

| Ubicación | Responsabilidad |
| --- | --- |
| `app/` | Ruta `/`, layout en español, estilos globales, metadatos y fuentes locales |
| `components/` | Componentes de inicio y estilos de navegación, carrusel y catálogo |
| `data/` | Catálogo ficticio y contenido editorial local |
| `public/atlas/` | Las tres ilustraciones locales del carrusel |
| `package.json`, `package-lock.json` | Scripts y dependencias reproducibles |
| `.gitignore`, `next.config.ts`, `tsconfig.json`, `eslint.config.mjs`, `postcss.config.mjs` | Configuración del proyecto |

## Cómo comprobar el funcionamiento

```bash
npm ci
npm run dev
```

Abrir <http://localhost:3000>. No se necesitan credenciales ni variables de entorno.

```bash
npm run lint
npm run typecheck
npm run build
npm run start
```

`npm run start` sirve la compilación local y requiere haber ejecutado `npm run build`. Detener `dev` antes de usar `start` en el mismo puerto.

## Pruebas realizadas y resultados

- Instalación limpia con `npm ci`; el primer intento superó el tiempo de ejecución disponible y se completó al repetirlo con caché preferida.
- El esqueleto arrancó antes del trabajo de diseño. La portada final devolvió HTTP 200 tanto con `dev` como con `start`. Se comprobó que `dev` ya no modifica `AGENTS.md`.
- ESLint sin avisos ni errores, tipos y compilación correctos. `npm audit` informó de cero vulnerabilidades conocidas en el árbol instalado en la fecha de comprobación.

## Limitaciones o tareas pendientes

No se comprobaron ni se modificaron los ajustes de Vercel. Supabase, APIs, autenticación y datos persistentes quedan fuera de esta etapa.
