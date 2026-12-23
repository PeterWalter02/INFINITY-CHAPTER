# Inicio de la comunidad

- Fecha: 2026-12-23
- Fase: 8
- Issue o rama (si existe): no especificada

## Objetivo

Dar el primer paso de la sección Comunidad con una página pública real dentro del proyecto, manteniendo fuera de alcance el foro y el chat funcionales hasta que existan sus requisitos de autenticación, moderación y protección.

## Cambios realizados

- Se añadió la ruta `/comunidad` con una página informativa en español.
- La página presenta dos espacios previstos, foro y chat en vivo, marcados claramente como "Próximamente".
- Se incluyó un bloque inicial de normas de convivencia como base revisable antes de habilitar publicación de contenido.
- Se actualizó la navegación principal para enlazar `Comunidad` a la nueva ruta y mantener `Novedades` como pendiente.

## Decisiones técnicas y motivos

- Se implementó una página estática de App Router, sin Supabase ni componentes cliente, porque la fase 8 exige antes normas, denuncia, moderación y protección frente a spam para abrir funcionalidades sociales reales.
- Se reutilizaron la cabecera, el pie y los tokens visuales existentes para mantener consistencia con la identidad actual.
- No se crearon rutas, tablas ni formularios de foro/chat para evitar simular capacidades que todavía no existen.

## Archivos relevantes

- `app/comunidad/page.tsx`
- `app/comunidad/community.css`
- `components/header.tsx`

## Cómo comprobar el funcionamiento

1. Ejecutar `npm run dev`.
2. Abrir `/comunidad`.
3. Comprobar que la cabecera marca `Comunidad` como sección actual y que `Novedades` sigue pendiente.
4. Revisar el contenido en móvil y escritorio.

## Pruebas realizadas y resultados

- `npm run lint`: pendiente de ejecutar en este cierre.
- `npm run typecheck`: pendiente de ejecutar en este cierre.
- `npm run build`: pendiente de ejecutar en este cierre.

## Limitaciones o tareas pendientes

- No hay foro, publicaciones, respuestas ni chat en tiempo real.
- Falta definir y aprobar el modelo de moderación, denuncias, bloqueo y tratamiento de spam antes de abrir interacción entre personas usuarias.
- Las normas mostradas son un borrador inicial y deben revisarse con Ana y Rubén.
