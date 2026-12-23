export const releaseGenres = {
  fantasy: { label: "Fantasía", icon: "sparkles", tone: "sage" },
  manga: { label: "Manga", icon: "bolt", tone: "terracotta" },
  contemporary: { label: "Narrativa contemporánea", icon: "book", tone: "heather" },
  science: { label: "Divulgación científica", icon: "orbit", tone: "petrol" },
  graphic: { label: "Novela gráfica", icon: "bookmark", tone: "periwinkle" },
  crime: { label: "Novela negra", icon: "key", tone: "denim" },
  romance: { label: "Romance", icon: "heart", tone: "rose" },
  art: { label: "Historia del arte", icon: "columns", tone: "vellum" },
  youngAdult: { label: "Juvenil", icon: "compass", tone: "mint" },
  mythology: { label: "Mitología", icon: "sun", tone: "sunshine" },
  horror: { label: "Terror", icon: "moon", tone: "slate" },
  memoir: { label: "Memorias", icon: "poetico", tone: "sand" },
} as const;

export type EditorialRelease = {
  title: string;
  author: string;
  genre: keyof typeof releaseGenres;
  publishedOn: `${number}-${number}-${number}`;
  source: { name: string; url: `https://${string}` };
};

// Fechas de las ediciones en castellano comercializadas en España.
export const editorialReleases: readonly EditorialRelease[] = [
  {
    title: "Los fuegos de Diciembre", author: "Brandon Sanderson", genre: "fantasy", publishedOn: "2026-12-10",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-los-fuegos-de-diciembre/9788410466715/18581196" },
  },
  {
    title: "Fate Rewinder n.º 1", author: "Fuuta Kimura", genre: "manga", publishedOn: "2026-12-02",
    source: { name: "PlanetadeLibros", url: "https://www.planetadelibros.com/libro-fate-rewinder-n-01-precio-especial/456838" },
  },
  {
    title: "El día menos pensado", author: "Mónica Carrillo", genre: "contemporary", publishedOn: "2026-11-25",
    source: { name: "PlanetadeLibros", url: "https://www.planetadelibros.com/libro-el-dia-menos-pensado/461034" },
  },
  {
    title: "Las diez claves de la realidad", author: "Frank Wilczek", genre: "science", publishedOn: "2026-11-25",
    source: { name: "PlanetadeLibros", url: "https://www.planetadelibros.com/libro-las-diez-claves-de-la-realidad/457287" },
  },
  {
    title: "Orgullo y prejuicio (novela gráfica)", author: "Ana Oncina", genre: "graphic", publishedOn: "2026-11-25",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-orgullo-y-prejuicio-novela-grafica/9791387780487/18585982" },
  },
  {
    title: "Donde lloran los demonios", author: "Pedro Martí", genre: "crime", publishedOn: "2026-11-25",
    source: { name: "PlanetadeLibros", url: "https://www.planetadelibros.com/libro-donde-lloran-los-demonios-serie-cesar-giralt-2/460531" },
  },
  {
    title: "Mensajes en tazas de café", author: "María Martínez", genre: "romance", publishedOn: "2026-11-18",
    source: { name: "PlanetadeLibros", url: "https://www.planetadelibros.com/libro-mensajes-en-tazas-de-cafe/458191" },
  },
  {
    title: "Arte Matrio", author: "Sara Rubayo", genre: "art", publishedOn: "2026-11-18",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-arte-matrio/9788449346095/18585926" },
  },
  {
    title: "Las sombras del Titanic", author: "Cécile Roumiguière", genre: "youngAdult", publishedOn: "2026-11-15",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-las-sombras-del-titanic/9788414071038/18782284" },
  },
  {
    title: "Mestra", author: "Madeline Miller", genre: "mythology", publishedOn: "2026-11-05",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-mestra/9791387596736/18343668" },
  },
  {
    title: "La abadía sin ojos", author: "Jordi Wild", genre: "horror", publishedOn: "2026-11-05",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-la-abadia-sin-ojos/9788466686884/18681282" },
  },
  {
    title: "Los escalones", author: "Sylvester Stallone", genre: "memoir", publishedOn: "2026-10-08",
    source: { name: "Casa del Libro", url: "https://www.casadellibro.com/libro-los-escalones/9788401036897/17219774" },
  },
];
