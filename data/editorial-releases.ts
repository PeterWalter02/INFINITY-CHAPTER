import type { GenreId } from "./catalog";

export type EditorialRelease = {
  id: `novedad-${string}`;
  isbn: string;
  title: string;
  author: string;
  genre: GenreId;
  subgenre?: string;
  synopsis: string;
  publishedOn: `${number}-${number}-${number}`;
  sourceUrl: `https://${string}`;
};

const dateFormat = new Intl.DateTimeFormat("es-ES", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

export function formatReleaseDate(date: string) {
  return dateFormat.format(new Date(date));
}

// Fechas de las ediciones en castellano comercializadas en España.
export const editorialReleases: readonly EditorialRelease[] = [
  {
    id: "novedad-los-fuegos-de-diciembre", title: "Los fuegos de Diciembre", author: "Brandon Sanderson", genre: "fantasia", publishedOn: "2026-12-10",
    synopsis: "Hoid relata la historia de Diciembre, una huérfana que crece en una tierra atravesada por ríos de sangre demoníaca. Una experiencia inesperada la lleva a cuestionar el papel que otros han elegido para ella.",
    isbn: "9788410466715", sourceUrl: "https://www.casadellibro.com/libro-los-fuegos-de-diciembre/9788410466715/18581196",
  },
  {
    id: "novedad-fate-rewinder-1", title: "Fate Rewinder n.º 1", author: "Fuuta Kimura", genre: "ciencia-ficcion", subgenre: "Manga", publishedOn: "2026-12-02",
    synopsis: "Los Rebobinadores son agentes de la Policía Espacio-Temporal. Un implante les permite retroceder en el tiempo para investigar muertes trágicas e intentar evitarlas.",
    isbn: "9791388102622", sourceUrl: "https://www.planetadelibros.com/libro-fate-rewinder-n-01-precio-especial/456838",
  },
  {
    id: "novedad-el-dia-menos-pensado", title: "El día menos pensado", author: "Mónica Carrillo", genre: "drama", subgenre: "Narrativa contemporánea", publishedOn: "2026-11-25",
    synopsis: "Después de perder al hombre al que amaba, Lucía viaja a Formentera. Volver a la isla de sus recuerdos será también una manera de descubrir quién quiere ser ahora.",
    isbn: "9788408328308", sourceUrl: "https://www.planetadelibros.com/libro-el-dia-menos-pensado/461034",
  },
  {
    id: "novedad-las-diez-claves-de-la-realidad", title: "Las diez claves de la realidad", author: "Frank Wilczek", genre: "no-ficcion", subgenre: "Divulgación científica", publishedOn: "2026-11-25",
    synopsis: "El físico y premio Nobel Frank Wilczek reúne diez ideas que ayudan a entender cómo describe el universo la ciencia moderna, pensadas para lectores sin formación especializada.",
    isbn: "9788491999348", sourceUrl: "https://www.planetadelibros.com/libro-las-diez-claves-de-la-realidad/457287",
  },
  {
    id: "novedad-orgullo-y-prejuicio-novela-grafica", title: "Orgullo y prejuicio (novela gráfica)", author: "Ana Oncina", genre: "romance", subgenre: "Novela gráfica", publishedOn: "2026-11-25",
    synopsis: "Ana Oncina adapta a Jane Austen al cómic. Entre bailes y compromisos, Elizabeth Bennet y el señor Darcy deben reconsiderar la primera impresión que se llevaron el uno del otro.",
    isbn: "9791387780487", sourceUrl: "https://www.casadellibro.com/libro-orgullo-y-prejuicio-novela-grafica/9791387780487/18585982",
  },
  {
    id: "novedad-donde-lloran-los-demonios", title: "Donde lloran los demonios", author: "Pedro Martí", genre: "misterio", subgenre: "Novela negra", publishedOn: "2026-11-25",
    synopsis: "Seis años después de cerrar el caso del Encerrador, César Giralt vuelve a enfrentarse a su pasado cuando aparece el cadáver de una joven en una playa de Calella junto a un código extraño.",
    isbn: "9788423370894", sourceUrl: "https://www.planetadelibros.com/libro-donde-lloran-los-demonios-serie-cesar-giralt-2/460531",
  },
  {
    id: "novedad-mensajes-en-tazas-de-cafe", title: "Mensajes en tazas de café", author: "María Martínez", genre: "romance", publishedOn: "2026-11-18",
    synopsis: "Han pasado dos años desde que Joel perdió a su madre en un atropello. Cuando empieza a hacer planes de nuevo, también empieza a entender qué significa seguir adelante sin olvidar lo que ha perdido.",
    isbn: "9788408326519", sourceUrl: "https://www.planetadelibros.com/libro-mensajes-en-tazas-de-cafe/458191",
  },
  {
    id: "novedad-arte-matrio", title: "Arte Matrio", author: "Sara Rubayo", genre: "no-ficcion", subgenre: "Historia del arte", publishedOn: "2026-11-18",
    synopsis: "Sara Rubayo recorre el patrimonio artístico español desde la prehistoria hasta comienzos del siglo XX. Cuevas, mezquitas, catedrales y retablos sirven para volver a mirar obras y lugares que a menudo damos por conocidos.",
    isbn: "9788449346095", sourceUrl: "https://www.casadellibro.com/libro-arte-matrio/9788449346095/18585926",
  },
  {
    id: "novedad-las-sombras-del-titanic", title: "Las sombras del Titanic", author: "Cécile Roumiguière", genre: "juvenil", subgenre: "Misterio histórico", publishedOn: "2026-11-15",
    synopsis: "En el París de los años veinte, Catherine sufre visiones relacionadas con el agua. Una sesión de hipnosis revela que sobrevivió al Titanic, pero aún ignora qué le ocurrió la noche del naufragio.",
    isbn: "9788414071038", sourceUrl: "https://www.casadellibro.com/libro-las-sombras-del-titanic/9788414071038/18782284",
  },
  {
    id: "novedad-mestra", title: "Mestra", author: "Madeline Miller", genre: "fantasia", subgenre: "Mitología", publishedOn: "2026-11-05",
    synopsis: "Madeline Miller reimagina el mito de Mestra, hija del rey de Tesalia. Poseidón le concede el don de cambiar de forma, un poder que marcará su destino y el de su padre maldito.",
    isbn: "9791387596736", sourceUrl: "https://www.casadellibro.com/libro-mestra/9791387596736/18343668",
  },
  {
    id: "novedad-la-abadia-sin-ojos", title: "La abadía sin ojos", author: "Jordi Wild", genre: "terror", publishedOn: "2026-11-05",
    synopsis: "Tras un escándalo, el sacerdote Lorenzo es enviado a un monasterio aislado al borde de un precipicio. El retiro que debía servirle para recuperarse pronto se vuelve inquietante.",
    isbn: "9788466686884", sourceUrl: "https://www.casadellibro.com/libro-la-abadia-sin-ojos/9788466686884/18681282",
  },
  {
    id: "novedad-los-escalones", title: "Los escalones", author: "Sylvester Stallone", genre: "no-ficcion", subgenre: "Memorias", publishedOn: "2026-10-08",
    synopsis: "Sylvester Stallone cuenta cómo llegó al cine y cómo nació Rocky. Los escalones del Museo de Arte de Filadelfia, convertidos en un símbolo por la película, sirven de punto de partida para recordar ese recorrido.",
    isbn: "9788401036897", sourceUrl: "https://www.casadellibro.com/libro-los-escalones/9788401036897/17219774",
  },
];
