"use client";

import Link from "next/link";
import { useRef, useState } from "react";
import { Brand } from "./brand";
import { Icon } from "./icon";

const pendingSections = ["Novedades", "Comunidad", "Mi biblioteca"];

export function Header({ isAdmin = false }: { isAdmin?: boolean }) {
  const [panel, setPanel] = useState<"menu" | "profile" | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const profileButton = useRef<HTMLButtonElement>(null);
  const home = isAdmin ? "/" : "";

  return (
    <header className="site-header" id="inicio"
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setPanel(null);
      }}
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !panel) return;
        event.preventDefault();
        (panel === "menu" ? menuButton : profileButton).current?.focus();
        setPanel(null);
      }}>
      <div className="shell header-inner">
        <Brand href={`${home}#inicio`} />
        <div className="header-actions">
          <a className="header-search" href={`${home}#buscar-libros`} aria-label="Buscar libros" onClick={() => setPanel(null)}>
            <span>Buscar libros</span>
            <Icon name="search" />
          </a>
          <Link className="header-admin" href="/admin" aria-label="Admin" aria-current={isAdmin ? "page" : undefined} onClick={() => setPanel(null)}>
            <Icon name="edit" /> <span>Admin</span>
          </Link>
          <button ref={profileButton} className="icon-button profile-button" type="button" aria-label="Perfil"
            aria-expanded={panel === "profile"} aria-controls="profile-preview"
            onClick={() => setPanel(panel === "profile" ? null : "profile")}>
            <Icon name="user" />
          </button>
          <button ref={menuButton} className="icon-button menu-button" type="button"
            aria-label={panel === "menu" ? "Cerrar menú" : "Abrir menú"} aria-controls="primary-nav" aria-expanded={panel === "menu"}
            onClick={() => setPanel(panel === "menu" ? null : "menu")}>
            <Icon name={panel === "menu" ? "close" : "menu"} />
          </button>
        </div>
        <nav id="primary-nav" className={`primary-nav${panel === "menu" ? " is-open" : ""}`} aria-label="Navegación principal">
          <ul>
            <li><a href={`${home}#inicio`} aria-current={isAdmin ? undefined : "page"} onClick={() => setPanel(null)}>Inicio</a></li>
            <li><a href={`${home}#generos`} onClick={() => setPanel(null)}>Explorar</a></li>
            <li className="mobile-search"><a href={`${home}#buscar-libros`} onClick={() => setPanel(null)}>Buscar libros</a></li>
            {pendingSections.map((section) => (
              <li key={section}><span className="pending-link">{section}<small>Próximamente</small></span></li>
            ))}
          </ul>
        </nav>
        <div className="profile-preview" id="profile-preview" hidden={panel !== "profile"}>
          <p>Tu espacio lector</p>
          <p role="status">{panel === "profile" && "El inicio de sesión estará disponible en una próxima etapa."}</p>
        </div>
      </div>
    </header>
  );
}
