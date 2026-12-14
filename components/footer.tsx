import { Brand } from "./brand";
import { Icon } from "./icon";

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-main">
          <div className="footer-intro">
            <Brand />
            <p>Un lugar para encontrar tu próximo libro y compartir las historias que te importan.</p>
          </div>
          <nav aria-label="Navegación del pie" className="footer-nav">
            <p className="eyebrow">ENCUENTRA TU HISTORIA</p>
            <a href="#generos">Explorar géneros</a>
            <a href="#destacados">Libros destacados</a>
            <a href="#recomendaciones">Recomendaciones</a>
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
