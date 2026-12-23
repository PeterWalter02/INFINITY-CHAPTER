import Image from "next/image";
import { hasBookGenre, prideGenreId, type CatalogBook, type GenreIcon } from "../data/catalog";
import { isPromotedGenre, promotedGenreStyle } from "../data/promoted-genres";
import { Icon } from "./icon";

const motifs: Record<string, string> = {
  fantasia: "M36 94V56a44 44 0 0 1 88 0v38M43 94V56a37 37 0 0 1 74 0v38M50 94l19-24 13 14 12-17 16 27M80 34v20m-10-10h20M58 67l2-4 2 4-2 4Zm39-11 2-4 2 4-2 4Z",
  romance: "M80 95V55m0 16c-23-1-35-15-35-29 17 2 30 9 35 23m0 17c24-1 35-12 37-26-20 1-32 10-37 23m0-23c-30-10-17-35-4-25l4 4 4-4c13-10 26 15-4 25Zm-29 31h58M43 34l-7-8m81 8 7-8",
  misterio: "M34 59c23-32 69-32 92 0-23 32-69 32-92 0Zm54-5a8 8 0 1 1-16 0 8 8 0 0 1 16 0Zm-5 7 6 13H71l6-13M80 17v12m0 60v12M44 28l10 9m62-9-10 9M44 90l10-9m62 9-10-9",
  "ciencia-ficcion": "M111 58a31 31 0 1 1-62 0 31 31 0 0 1 62 0ZM32 80c-12-10 56-46 87-49 10-1 16 1 10 8-11 13-65 41-89 43-4 0-7 0-8-2ZM44 39l-2-9-9-2 9-2 2-9 2 9 9 2-9 2Zm76 38v14m-7-7h14M80 14v9m0 71v9",
  drama: "M76 85h29m-27 0 3-44h19l3 44M78 40l12-12 13 12H78Zm7 7h11v9H85Zm-6 7-40 9m40-15-36-8m-9 40c18 5 31-4 48 0s27 7 44 0M34 93c18 5 31-4 48 0s27 7 44 0M63 36a20 20 0 0 0-20 20",
  thriller: "M90 13 51 65h24l-5 36 39-54H85l5-34ZM39 46h13m56 22h13M47 31l13 8m40 45 13 8M35 83l18-6m54-40 18-6",
  terror: "M39 98V57l20-13v54m0 0V39l21-18 21 18v59m0 0V44l20 13v41m-91 0h100M72 98V70a8 8 0 0 1 16 0v28m-8-57v10m-5-5h10M39 30c-10-3-15-13-10-22-12 15 0 28 10 22Zm87 1v10m-5-5h10",
  juvenil: "M41 25l29 12 23-10 26 12v54l-26-12-23 10-29-12V25Zm29 12v54m23-64v54M52 59c15-19 24 11 38 3 8-4 7-13 18-15m-4-2 7 0-2 8M52 14v12m-6-6h12m60 75v12m-6-6h12",
  historica: "M117 59a37 37 0 1 1-74 0 37 37 0 0 1 74 0ZM80 28v6m0 50v6M49 59h6m50 0h6M80 40v19l15 11m-65 29c12-4 22-4 32 0s22 4 35 0 23-5 33 0m-93 9c10-4 20-4 30 0s20 4 30 0 20-5 26-2",
  "no-ficcion": "M80 103c1-27-4-56 12-82m-12 57c-17-26-40-26-47-19 9 16 22 22 47 19Zm0 10c17-17 35-17 47-8-9 12-25 16-47 8Zm3-23c6-18 23-29 35-27-2 15-14 25-35 27Zm-3-11C64 38 66 23 71 16c13 4 17 18 9 38Z",
};

const literaryMotifs = new Map<string, GenreIcon>([
  ["aventuras", "compass"], ["poesia", "poetico"], ["social", "community"], ["teatro", "masks"],
  ["k", "bookmark"], ["psicologica", "brain"], ["clasicos", "columns"],
]);

export function BookCover({ book }: { book: CatalogBook }) {
  const pride = hasBookGenre(book, prideGenreId);
  const motif = book.genre === "infantil" ? "rocket" : isPromotedGenre(book.genre) ? book.genre : literaryMotifs.get(book.genre);
  return (
    <div className={`book-cover cover--${book.tone}${pride ? " pride-cover" : ""}`} style={promotedGenreStyle(book.tone)} aria-hidden="true">
      {book.coverImage ? (
        <div className="cover-artwork">
          <Image src={book.coverImage} alt="" fill unoptimized />
        </div>
      ) : (
        <div className="cover-content">
          <p className="cover-imprint">I<span>✦</span>C</p>
          {pride ? <Icon name="rainbow" className="cover-motif pride-cover-motif" />
            : motif ? <Icon name={motif} className="cover-motif literary-cover-motif" strokeWidth={1} />
            : <svg className="cover-motif" viewBox="0 0 160 112" fill="none" focusable="false">
            <path d={motifs[book.genre] ?? motifs.fantasia} stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>}
          <p className="cover-title">{book.title}</p>
          <p className="cover-author">{book.author}</p>
        </div>
      )}
    </div>
  );
}
