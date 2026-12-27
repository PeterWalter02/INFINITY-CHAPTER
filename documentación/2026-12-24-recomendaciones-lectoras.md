# Recomendaciones de lectura personalizadas

- Fecha: 2026-12-24
- Fase: Ampliación sobre biblioteca y valoraciones
- Rama: `main` (trabajo local sin publicar)

## Objetivo

Ofrecer recomendaciones reales basadas en las valoraciones de 1 a 5 estrellas guardadas en `reader_library`, con filtrado colaborativo entre personas con gustos parecidos, arranque en frío y sin exponer datos de otras personas usuarias.

## Cambios realizados

- `supabase/migrations/2026122401_reader_recommendations.sql`: función `public.recommend_books_for_reader(p_limit integer default 8)`.
- `supabase/tests/reader_recommendations.sql`: pruebas SQL transaccionales de algoritmo y permisos.
- `data/recommendations.ts`: cliente RPC que valida y normaliza la respuesta.
- `components/reader-recommendations.tsx`: sección «Recomendado para ti», visible solo con sesión iniciada, con portada y motivo breve.
- `app/page.tsx`: integración de la sección en la página de inicio.
- `components/catalog.css`: estilo `.for-you-reason` para la frase de motivo.

## Decisiones técnicas y motivos

- `reader_library` tiene RLS restrictivo a las filas propias, así que el navegador no puede leer valoraciones ajenas. La función es `security definer`, `stable` y con `set search_path = ''`: calcula todo en el servidor de base de datos y solo devuelve `book_id`, `score`, `reason` y `reason_book_id`.
- `reason_book_id` siempre pertenece a un libro que la persona que llama marcó con 3, 4 o 5 estrellas; nunca se devuelve identificadores de usuario, valoraciones individuales ajenas ni reseñas.
- Solo se consideran filas con `status = 'read'` y `rating` no nulo (el disparador de `reader_reviews` ya garantiza esa coherencia). Los libros de la biblioteca propia quedan excluidos, incluidos los valorados con 1 o 2 estrellas.
- Filtrado colaborativo: se comparan valoraciones compartidas con al menos 2 libros en común. La similitud por persona es `1.0` cuando ambas coinciden en altas (3-5) o bajas (1-2) y decrece `0.25` por cada estrella de diferencia; se aceptan similitudes ≥ 0.6.
- Puntuación de un candidato: media ponderada de las notas (3-5) que le dieron esas personas parecidas, multiplicada por `1 + min(suma de similitudes, 10) / 5`, que combina afinidad y respaldo. Se exigen al menos 5 valoraciones propias para activar esta vía.
- Arranque en frío (< 5 valoraciones o sin candidatos colaborativos suficientes): se completan huecos con libros del mismo género (incluidos géneros adicionales) o autoría de los libros propios mejor valorados (`reason = 'affinity'`), y finalmente con los mejor valorados del catálogo (`reason = 'popular'`), usando la media agregada de valoraciones de lectores y, si no existe, la puntuación del catálogo.
- La puntuación se redondea a 4 decimales para no exponer precisión innecesaria. Los permisos se limitan a `execute` para `authenticated`.

## Archivos relevantes

- [Migración SQL](../supabase/migrations/2026122401_reader_recommendations.sql)
- [Pruebas SQL](../supabase/tests/reader_recommendations.sql)
- [Cliente de recomendaciones](../data/recommendations.ts)
- [Sección de portada](../components/reader-recommendations.tsx)

## Cómo comprobar el funcionamiento

1. Ejecutar las migraciones `supabase/migrations/2026122401_reader_recommendations.sql`, `supabase/migrations/2026122701_fix_reader_recommendations_ambiguity.sql` y `supabase/migrations/2026122702_recommend_from_three_stars.sql` en el SQL Editor de Supabase.
2. Opcionalmente ejecutar `supabase/tests/reader_recommendations.sql` como propietario de la base de datos (los datos de prueba se revierten con `rollback`).
3. Iniciar sesión, abrir la portada y comprobar la sección «Recomendado para ti»; cerrar sesión y verificar que desaparece.
4. Puntuar varios libros leídos y volver a la portada: las recomendaciones se recalculan al cargar o al volver a la pestaña.

## Pruebas realizadas y resultados

- `npm run lint`: correcto.
- `npm run typecheck`: correcto.
- `npm run build`: correcto.
- `supabase/tests/reader_recommendations.sql`: escrito pero **no ejecutado** en este entorno (no hay `psql` ni CLI de Supabase instalados). Queda pendiente ejecutarlo contra la base de datos de desarrollo.

## Limitaciones o tareas pendientes

- Aplicar la migración en Supabase para activar el RPC; hasta entonces la sección muestra un mensaje de error de carga al iniciar sesión.
- El filtrado colaborativo necesita al menos 2 libros coincidentes y 5 valoraciones propias; con comunidades pequeñas predominará el arranque en frío.
- Los motivos no nombran a otras personas; el motivo «Porque te gustó X» usa exclusivamente el título de un libro valorado por la persona actual.

## Corrección (2026-12-27)

- La función fallaba en ejecución con `42702 column reference "book_id" is ambiguous`: los parámetros de salida de `RETURNS TABLE` coincidían con columnas de los CTE en PL/pgSQL. La nueva migración `2026122701_fix_reader_recommendations_ambiguity.sql` reemplaza la función con `#variable_conflict use_column`.
- Tras corregir la ambigüedad apareció un segundo error de ejecución, `42803 column "c.rating" must appear in the GROUP BY clause`, en el CTE `affinity`. Se sustituyó por `max(c.rating)`.
- La función corregida se probó con PGlite reproduciendo las tablas y datos de `supabase/tests/reader_recommendations.sql`: devuelve recomendaciones colaborativas, de afinidad y populares, y rechaza llamadas sin sesión.
- Se cambió el umbral positivo a 3-5 estrellas y 1-2 siguen siendo señales negativas. La migración `2026122702_recommend_from_three_stars.sql` sustituye la función; las pruebas añaden un caso de 3 estrellas que genera afinidad y un caso de 2 estrellas que no la genera.
- Pendiente: aplicar las migraciones en Supabase y ejecutar `supabase/tests/reader_recommendations.sql` contra la base de datos.
