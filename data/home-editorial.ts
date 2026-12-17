export const slides = [
  {
    id: "umbral",
    preview: "Historias por descubrir",
    kicker: "TU UNIVERSO LECTOR",
    title: "Tu próxima",
    accent: "gran historia.",
    description: "Hay un libro para cada momento. Descubre historias que se quedan contigo mucho después de la última página.",
    action: "Empieza a explorar",
    href: "#generos",
    alt: "Un libro de tapas oscuras con sus páginas levantadas como un abanico.",
  },
  {
    id: "constelacion",
    preview: "Viajes de papel",
    kicker: "COORDENADAS IMPOSIBLES",
    title: "Viaja más allá",
    accent: "de lo posible.",
    description: "De órbitas lejanas a mundos que solo existen en el papel: la imaginación también tiene su propio mapa.",
    action: "Ver los destacados",
    href: "#destacados",
    alt: "Un libro antiguo abierto con varias páginas claras suspendidas a mitad de giro.",
  },
  {
    id: "mareas",
    preview: "Lecturas sin prisa",
    kicker: "BRÚJULA LITERARIA",
    title: "Historias que",
    accent: "dejan huella.",
    description: "A veces basta una página para volver a un lugar que no sabías que echabas de menos.",
    action: "Ver recomendaciones",
    href: "#recomendaciones",
    alt: "Un libro abierto visto de cerca, con un abanico de páginas en tonos cálidos.",
  },
] as const;

export const recommendations = [
  {
    bookId: "dune",
    number: "01",
    label: "PARA CAMBIAR DE MUNDO",
    title: "Un planeta de arena",
    description: "En Arrakis, la lucha por controlar una especia altera el destino de Paul Atreides y de su familia.",
    tone: "lilac",
  },
  {
    bookId: "la-casa-de-bernarda-alba",
    number: "02",
    label: "PARA LEER TEATRO",
    title: "El peso del silencio",
    description: "Bernarda impone un luto de ocho años a sus hijas. Dentro de la casa, el deseo de libertad choca con su autoridad.",
    tone: "sage",
  },
] as const;
