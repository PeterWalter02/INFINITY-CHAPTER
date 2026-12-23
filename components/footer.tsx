import Link from "next/link";
import { Brand } from "./brand";
import { Icon } from "./icon";

export function Footer({ onHomePage = true }: { onHomePage?: boolean }) {
  const home = onHomePage ? "" : "/";
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-main">
          <div className="footer-intro">
            <Brand href={`${home}#inicio`} />
            <p>Un lugar para encontrar tu próximo libro y compartir las historias que te importan.</p>
          </div>
          <nav aria-label="Navegación del pie" className="footer-nav">
            <p className="eyebrow">ENCUENTRA TU HISTORIA</p>
            <a href={`${home}#generos`}>Explorar géneros</a>
            <a href={`${home}#destacados`}>Libros destacados</a>
            <Link href="/novedades">Novedades editoriales</Link>
            <a href={`${home}#recomendaciones`}>Recomendaciones</a>
          </nav>
          <p className="footer-signature">Las buenas historias<br /> <em>no tienen final.</em></p>
        </div>
        <div className="footer-bottom">
          <p>INFINITY-CHAPTER · Primera edición</p>
          <a href="#inicio" className="back-to-top">Volver arriba <Icon name="northEast" /></a>
        </div>
      </div>
    </footer>
  );
}
