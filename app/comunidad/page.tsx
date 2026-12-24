import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "../../components/footer";
import { Header } from "../../components/header";
import { Icon } from "../../components/icon";
import "./community.css";

export const metadata: Metadata = {
  title: "Comunidad · INFINITY-CHAPTER",
  description: "Un espacio para compartir lecturas con respeto y ganas de conversar.",
};

const spaces = [
  {
    icon: "community" as const,
    title: "Foro",
    status: "Foro lector",
    href: "/comunidad/foro",
    text: "Un lugar para abrir conversaciones sobre libros, autores y lecturas que te hayan marcado.",
  },
  {
    icon: "sparkles" as const,
    title: "Chat en vivo",
    status: "Próximamente",
    text: "Encuentros en tiempo real para comentar lecturas y descubrir nuevas recomendaciones.",
  },
];

const rules = [
  "Trata a las demás personas con respeto y cuidado.",
  "Comparte opiniones sobre libros sin ataques personales.",
  "Avisa antes de revelar spoilers importantes.",
  "No publiques spam, publicidad engañosa ni contenido ofensivo.",
];

export default function CommunityPage() {
  return (
    <div className="home-edition">
      <a className="skip-link" href="#contenido">Saltar al contenido</a>
      <Header onHomePage={false} onCommunityPage />
      <main id="contenido" className="shell community-main" tabIndex={-1}>
        <div className="community-intro">
          <p className="eyebrow section-kicker"><Icon name="community" /> LECTORAS Y LECTORES</p>
          <h1 className="section-title">Comunidad</h1>
          <p>Un espacio para compartir lecturas con calma, respeto y buenas conversaciones.</p>
        </div>

        <section aria-labelledby="community-spaces-title">
          <h2 className="community-section-title" id="community-spaces-title">Espacios de la comunidad</h2>
          <ul className="community-grid">
            {spaces.map((space) => (
              <li className="community-card" key={space.title}>
                <p className="community-card-icon"><Icon name={space.icon} /></p>
                <p className="community-status">{space.status}</p>
                <h3>{space.title}</h3>
                <p>{space.text}</p>
                {space.href && <Link className="text-action" href={space.href}>Abrir foro <Icon name="arrow" /></Link>}
              </li>
            ))}
          </ul>
        </section>

        <section className="community-rules" aria-labelledby="community-rules-title">
          <div className="community-rules-copy">
            <p className="eyebrow">ANTES DE ABRIR LAS PUERTAS</p>
            <h2 className="community-section-title" id="community-rules-title">Normas de convivencia</h2>
            <p>Puedes denunciar un hilo o una respuesta para que moderación la revise.</p>
          </div>
          <ul className="community-rules-list">
            {rules.map((rule) => (
              <li key={rule}><Icon name="check" /> <span>{rule}</span></li>
            ))}
          </ul>
        </section>
      </main>
      <Footer onHomePage={false} />
    </div>
  );
}
