# Migración y carga inicial del catálogo en Supabase

- Fecha: 2026-12-15
- Fase: 2 — Catálogo
- Base: `feature/mvp-supabase`

## Objetivo

Crear `public.books` en el proyecto de desarrollo compartido y cargar los diez libros del catálogo inicial desde la terminal.

## Cambios realizados

- Se aplicó la migración `20261215_create_books.sql` en `infinity-chapter-dev`. La tabla tiene RLS activada y una política de lectura.
- `supabase/seed.sql` carga el catálogo inicial. Si ya hay un libro con el mismo título y autoría, deja intacta esa fila.
- `.gitignore` excluye `supabase/.temp/`, donde la CLI guarda metadatos de la vinculación local.

## Cómo comprobar el funcionamiento

Desde la raíz del repositorio, inicia sesión con `npx supabase login` y vincula el proyecto de desarrollo con `npx supabase link --project-ref TU_PROJECT_REF`. Para inicializar un proyecto de desarrollo nuevo, comprueba el destino indicado por la CLI antes de confirmar:

```powershell
npx supabase db push --remote --dry-run
npx supabase db push --remote --skip-vault
npx supabase db query --remote --file supabase/seed.sql
```

Para verificar la carga en un proyecto ya inicializado:

```powershell
npx supabase db query --remote --read-only "select title, author, genre from public.books order by title"
```

También se pueden consultar los libros en **Table Editor → public → books** del proyecto de desarrollo.

## Pruebas realizadas y resultados

La CLI registró la migración `20261215`. Una consulta remota de solo lectura confirmó diez libros, diez géneros, cinco destacados, RLS activa y la política `books_public_read`.

## Limitaciones o tareas pendientes

La web todavía utiliza su catálogo local. La carga no importa las portadas guardadas en los navegadores.
