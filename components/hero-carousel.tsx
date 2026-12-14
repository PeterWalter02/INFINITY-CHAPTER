"use client";

import Image from "next/image";
import { useEffect, useState, useSyncExternalStore } from "react";
import { slides } from "../data/home-editorial";
import { HeroDoodles } from "./hero-doodles";
import { Icon } from "./icon";
import "./hero-carousel.css";

const motionQuery = "(prefers-reduced-motion: reduce)";
const rotationInterval = 10_000;

function subscribeToMotion(onChange: () => void) {
  const media = window.matchMedia(motionQuery);
  media.addEventListener("change", onChange);
  return () => media.removeEventListener("change", onChange);
}

const prefersReducedMotion = () => window.matchMedia(motionQuery).matches;
const serverMotionSnapshot = () => true;

export function HeroCarousel() {
  const [index, setIndex] = useState(0);
  const [rotation, setRotation] = useState<boolean | null>(null);
  const [hovering, setHovering] = useState(false);
  const reducedMotion = useSyncExternalStore(subscribeToMotion, prefersReducedMotion, serverMotionSnapshot);
  const playing = rotation ?? !reducedMotion;
  const slide = slides[index];

  useEffect(() => {
    if (!playing || hovering) return;
    const timer = window.setInterval(() => setIndex((current) => (current + 1) % slides.length), rotationInterval);
    return () => window.clearInterval(timer);
  }, [playing, hovering]);

  function goTo(next: number) {
    setRotation(false);
    setIndex((next + slides.length) % slides.length);
  }

  return (
    <section className="hero" aria-label="Selección de historias" aria-roledescription="carrusel"
      onPointerEnter={(event) => { if (event.pointerType === "mouse") setHovering(true); }}
      onPointerLeave={() => setHovering(false)}
      onFocusCapture={(event) => {
        const target = event.target as HTMLElement;
        if (!target.closest("[data-rotation]") || target.matches(":focus-visible")) setRotation(false);
      }}
      onKeyDown={(event) => {
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        event.preventDefault();
        goTo(index + (event.key === "ArrowLeft" ? -1 : 1));
      }}>
      <h1 className="sr-only">INFINITY-CHAPTER · Descubre tu próxima lectura</h1>
      <svg className="hero-wave" viewBox="0 0 1440 468" preserveAspectRatio="none" aria-hidden="true">
        <path className="hero-wave-edge" d="M0 315C237 355 372 342 545 267 818 149 1046 68 1440 58V468H0Z" />
        <path className="hero-wave-fill" d="M0 338c215 37 391 23 570-63C846 142 1083 75 1440 72v396H0Z" />
      </svg>
      <HeroDoodles />
      <div className="shell hero-controls">
        <div className="hero-playback" role="group" aria-label="Reproducción del carrusel">
          <button type="button" data-rotation className="icon-button hero-play" onClick={() => setRotation(!playing)}
            aria-label={playing ? "Pausar carrusel" : "Reproducir carrusel"}>
            <Icon name={playing ? "pause" : "play"} />
          </button>
          <span aria-hidden="true">0{index + 1} <span className="hero-playback-divider">/</span> 0{slides.length}</span>
        </div>
        <div className="hero-chapters" role="group" aria-label="Navegar por el carrusel">
          <button type="button" className="icon-button hero-prev" aria-label="Diapositiva anterior" onClick={() => goTo(index - 1)}><Icon name="left" /></button>
          <div className="hero-pagination">
            {slides.map(({ id, preview }, position) => (
              <button type="button" className="hero-dot" key={id} onClick={() => goTo(position)}
                aria-current={position === index ? "true" : undefined} aria-label={`Diapositiva ${position + 1}: 0${position + 1} ${preview}`}>
                <span className="hero-dot-photo"><Image src={`/lecturas/${id}-detalle.webp`} alt="" width={450} height={218} unoptimized /></span>
                <span className="hero-dot-caption"><span>0{position + 1}</span> {preview}</span>
              </button>
            ))}
          </div>
          <button type="button" className="icon-button hero-next" aria-label="Diapositiva siguiente" onClick={() => goTo(index + 1)}><Icon name="right" /></button>
        </div>
      </div>
      <div className="shell hero-frame" aria-live={playing ? "off" : "polite"} aria-atomic="true">
        <div className="hero-slide" key={slide.id} role="group" aria-roledescription="diapositiva" aria-label={`${index + 1} de ${slides.length}`}>
          <div className="hero-copy">
            <p className="eyebrow hero-kicker"><Icon name="sparkles" /> {slide.kicker}</p>
            <h2>{slide.title} <em>{slide.accent}</em></h2>
          </div>
          <div className="hero-art">
            <Image src={`/lecturas/${slide.id}.webp`} alt={slide.alt} fill unoptimized preload={index === 0} loading={index === 0 ? undefined : "eager"} />
          </div>
          <div className="hero-note">
            <p className="eyebrow">EL PUNTO DE LECTURA</p>
            <p className="hero-description">{slide.description}</p>
          </div>
          <div className="hero-cta">
            <p>Un libro cambia el ritmo.</p>
            <a className="primary-button hero-action" href={slide.href}>{slide.action}<Icon name="arrow" /></a>
          </div>
        </div>
      </div>
    </section>
  );
}
