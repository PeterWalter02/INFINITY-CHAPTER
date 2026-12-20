import Link from "next/link";

export default function BookNotFound() {
  return (
    <section className="book-detail-message">
      <h1 className="section-title">No encontramos ese libro</h1>
      <p>Es posible que se haya retirado del catálogo.</p>
      <Link className="text-action" href="/#destacados">Volver al catálogo</Link>
    </section>
  );
}
