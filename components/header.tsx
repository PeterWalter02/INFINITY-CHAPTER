"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef, useState } from "react";
import { avatarUrl } from "../data/user-profile";
import { useAuth } from "./auth-provider";
import { Brand } from "./brand";
import { Icon } from "./icon";

function HeaderAvatar({ src }: { src: string }) {
  const [failed, setFailed] = useState(false);
  return failed ? <Icon name="user" /> : (
    <Image className="header-avatar" src={src} alt="" fill unoptimized sizes="44px" onError={() => setFailed(true)} />
  );
}

export function Header({ isAdmin = false, onHomePage = !isAdmin, onLibraryPage = false, onReleasesPage = false, onCommunityPage = false }: {
  isAdmin?: boolean; onHomePage?: boolean; onLibraryPage?: boolean; onReleasesPage?: boolean; onCommunityPage?: boolean;
}) {
  const { session, access, profile } = useAuth();
  const [panel, setPanel] = useState<"menu" | "profile" | null>(null);
  const menuButton = useRef<HTMLButtonElement>(null);
  const profileButton = useRef<HTMLButtonElement>(null);
  const home = onHomePage ? "" : "/";
  const avatar = avatarUrl(profile?.avatarPath ?? null);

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
          {access === "admin" && <Link className="header-admin" href="/admin" aria-label="Admin" aria-current={isAdmin ? "page" : undefined} onClick={() => setPanel(null)}>
            <Icon name="edit" /> <span>Admin</span>
          </Link>}
          {session === null && <Link className="header-login" href="/cuenta" onClick={() => setPanel(null)}>
            Iniciar sesión
          </Link>}
          <button ref={profileButton} className="icon-button profile-button" type="button" aria-label="Perfil"
            aria-expanded={panel === "profile"} aria-controls="profile-preview"
            onClick={() => setPanel(panel === "profile" ? null : "profile")}>
            {avatar ? <HeaderAvatar key={avatar} src={avatar} /> : <Icon name="user" />}
          </button>
          <button ref={menuButton} className="icon-button menu-button" type="button"
            aria-label={panel === "menu" ? "Cerrar menú" : "Abrir menú"} aria-controls="primary-nav" aria-expanded={panel === "menu"}
            onClick={() => setPanel(panel === "menu" ? null : "menu")}>
            <Icon name={panel === "menu" ? "close" : "menu"} />
          </button>
        </div>
        <nav id="primary-nav" className={`primary-nav${panel === "menu" ? " is-open" : ""}`} aria-label="Navegación principal">
          <ul>
            <li><a href={`${home}#inicio`} aria-current={home ? undefined : "page"} onClick={() => setPanel(null)}>Inicio</a></li>
            <li><a href={`${home}#generos`} onClick={() => setPanel(null)}>Explorar</a></li>
            <li className="mobile-search"><a href={`${home}#buscar-libros`} onClick={() => setPanel(null)}>Buscar libros</a></li>
            <li><Link href="/novedades" aria-current={onReleasesPage ? "page" : undefined} onClick={() => setPanel(null)}>Novedades</Link></li>
            <li><Link href="/comunidad" aria-current={onCommunityPage ? "page" : undefined} onClick={() => setPanel(null)}>Comunidad</Link></li>
            <li><Link href="/biblioteca" aria-current={onLibraryPage ? "page" : undefined} onClick={() => setPanel(null)}>Mi biblioteca</Link></li>
          </ul>
        </nav>
        <div className="profile-preview" id="profile-preview" hidden={panel !== "profile"}>
          <p>Tu espacio lector</p>
          {session === undefined ? <p role="status">Comprobando la sesión…</p>
            : session ? <Link className="text-action" href="/cuenta" onClick={() => setPanel(null)}>Mi cuenta</Link>
            : <>
              <Link className="text-action" href="/cuenta" onClick={() => setPanel(null)}>Iniciar sesión</Link>{" "}
              <Link className="text-action" href="/cuenta?modo=registro" onClick={() => setPanel(null)}>Crear cuenta</Link>
            </>}
        </div>
      </div>
    </header>
  );
}
