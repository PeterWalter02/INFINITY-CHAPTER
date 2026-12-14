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
    bookId: "orbita",
    number: "01",
    label: "PARA CAMBIAR DE MUNDO",
    title: "Un viaje fuera de órbita",
    description: "Una señal cruza el vacío. Solo alguien que aún escribe en papel puede descifrarla.",
    tone: "lilac",
  },
  {
    bookId: "mareas",
    number: "02",
    label: "PARA LEER SIN PRISA",
    title: "Volver cuando baja la marea",
    description: "Una casa frente al mar guarda la versión de una familia que nunca se atrevió a contar su historia.",
    tone: "sage",
  },
] as const;
