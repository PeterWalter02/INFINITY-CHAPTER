export const genres = [
  { id: "fantasia", name: "Fantasía", icon: "sparkles", tone: "sage" },
  { id: "romance", name: "Romance", icon: "heart", tone: "rose" },
  { id: "misterio", name: "Misterio", icon: "key", tone: "sand" },
  { id: "ciencia-ficcion", name: "Ciencia ficción", icon: "orbit", tone: "lilac" },
  { id: "drama", name: "Drama", icon: "waves", tone: "blue" },
  { id: "thriller", name: "Thriller", icon: "bolt", tone: "sand" },
  { id: "terror", name: "Terror", icon: "moon", tone: "lilac" },
  { id: "juvenil", name: "Juvenil", icon: "sun", tone: "rose" },
  { id: "historica", name: "Novela histórica", icon: "arch", tone: "blue" },
  { id: "no-ficcion", name: "No ficción", icon: "leaf", tone: "sage" },
] as const;

export type GenreId = (typeof genres)[number]["id"];

export function getGenre(genreId: GenreId) {
  return genres.find((genre) => genre.id === genreId)!;
}

export type DemoBook = {
  id: string;
  title: string;
  author: string;
  genre: GenreId;
  sampleRating: number;
  tone: "forest" | "coral" | "ink" | "violet" | "ocean" | "amber";
  featured?: boolean;
};

// Los títulos, las autorías, las portadas y las puntuaciones son ficticios.
export const books: readonly DemoBook[] = [
  { id: "atlas", title: "El atlas de las sombras", author: "Vera Montealba", genre: "fantasia", sampleRating: 4.8, tone: "forest", featured: true },
  { id: "verano", title: "Donde acaba el verano", author: "Inés Valverde", genre: "romance", sampleRating: 4.5, tone: "coral", featured: true },
  { id: "niebla", title: "El archivo de la niebla", author: "Bruno Ladera", genre: "misterio", sampleRating: 4.7, tone: "ink", featured: true },
  { id: "orbita", title: "Órbita de papel", author: "Alma Sidera", genre: "ciencia-ficcion", sampleRating: 4.6, tone: "violet", featured: true },
  { id: "mareas", title: "La casa de las mareas", author: "Lúa Ribera", genre: "drama", sampleRating: 4.9, tone: "ocean", featured: true },
  { id: "senal", title: "La última señal", author: "Elías Ladera", genre: "thriller", sampleRating: 4.4, tone: "amber" },
  { id: "habitacion", title: "La habitación sin alba", author: "Nora Almagro", genre: "terror", sampleRating: 4.2, tone: "violet" },
  { id: "mapa", title: "El mapa de los casi", author: "Gael Abril", genre: "juvenil", sampleRating: 4.3, tone: "coral" },
  { id: "reloj", title: "El reloj de la ciudad sumergida", author: "Mara Roldán", genre: "historica", sampleRating: 4.6, tone: "ocean" },
  { id: "bosque", title: "Una gramática del bosque", author: "Olivia Fresno", genre: "no-ficcion", sampleRating: 4.7, tone: "forest" },
];
