# Administración local del catálogo

- Fecha: 2026-12-15
- Fase: prototipo local de administración
- Rama: `admin`

## Objetivo

Dar de alta libros por género, editar sus datos y cargar la imagen de la portada original conservando la base de color y el lomo del diseño editorial.

## Cambios realizados

- La cabecera enlaza a `/admin`. En el panel se puede filtrar el listado por género, seleccionar un libro o empezar uno nuevo.
- El formulario modifica título, autoría, género, color de portada, puntuación de ejemplo opcional y presencia en destacados.
- La vista previa muestra toda la imagen sin recortes dentro del marco del libro. Se admiten JPG, PNG y WebP de hasta 5 MB; quitar la imagen recupera la portada ilustrada.
- El buscador, los filtros, los destacados y las recomendaciones consultan el catálogo local al navegar al inicio.
- El catálogo inicial reúne diez obras publicadas, una por género, sin puntuaciones iniciales. Las recomendaciones presentan *Dune* y *La casa de Bernarda Alba*.

## Decisiones técnicas y motivos

Los cambios y las imágenes se guardan en IndexedDB, que persiste al recargar y evita el límite más reducido de `localStorage` para archivos. Solo se guardan los libros añadidos o editados, por ID. El catálogo inicial sigue en `data/catalog.ts` y las ediciones se aplican sobre esa base. Al retirar los diez ejemplos ficticios, se dejan de mostrar sus ediciones previas sin borrar los libros añadidos desde Admin. La vista previa, las tarjetas y las recomendaciones reutilizan `BookCover`; las obras del catálogo inicial usan diseños propios, no portadas de editoriales.

## Archivos relevantes

- `app/admin/`: ruta y estilos del panel.
- `components/book-admin.tsx`: selección, formulario, carga de imagen y vista previa.
- `components/catalog-provider.tsx` y `data/local-catalog.ts`: catálogo compartido y persistencia local.
- `components/header.tsx` y `components/book-cover.tsx`: acceso y representación de portadas.

## Cómo comprobar el funcionamiento

1. Ejecuta `npm run dev`, abre [el inicio](http://localhost:3000) y pulsa **Admin**.
2. Selecciona un libro, cambia su título o sube una imagen, mira la vista previa y pulsa **Guardar libro**. Puedes usar una de las imágenes de `public/lecturas/` para probar.
3. Filtra por un género, pulsa **Nuevo libro**, completa el título y la autoría y guarda. Búscalo por título o género en el inicio.
4. Recarga el navegador para comprobar que ambos cambios persisten. Para recuperar el diseño ilustrado, edita el primer libro, pulsa **Quitar imagen** y guarda.

## Pruebas realizadas y resultados

- `npm run lint`, `npm run typecheck` y `npm run build` correctos.
- En Chrome con Playwright: alta y edición, cambio de género, filtros y búsqueda, rechazo de formatos y tamaños no admitidos, vista previa, reemplazo y retirada de portada. Se verificó la persistencia tras recargar, el aislamiento entre perfiles del navegador y los estados de carga, error y género vacío.
- Con el catálogo actualizado, se comprobaron las diez obras, las dos recomendaciones y la conservación de libros añadidos previamente al retirar los ejemplos ficticios.
- Se comprobó el diseño adaptable desde 320 px y Axe no detectó incidencias en los estados analizados.

## Limitaciones o tareas pendientes

El panel no requiere autenticación. Los datos no se comparten entre navegadores, dispositivos ni direcciones distintas (por ejemplo, `localhost` y `127.0.0.1`); si el catálogo ya estaba abierto en otra pestaña, recárgala para ver los cambios. Al borrar los datos del sitio se pierden las ediciones locales.

Cuando se incorpore el catálogo compartido en Supabase, el acceso a la ruta y las escrituras deberán exigir el rol administrador, con permisos comprobados en el servidor y en las políticas de la base de datos y de almacenamiento.
