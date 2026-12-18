"use client";

import { useEffect, useId, useRef } from "react";

export function Brand({ href = "#inicio" }: { href?: string }) {
  const eye = useRef<HTMLSpanElement>(null);
  const uid = useId().replace(/:/g, "");

  useEffect(() => {
    const el = eye.current;
    if (!el) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    const set = (x: number, y: number) => {
      el.style.setProperty("--px", `${x.toFixed(2)}px`);
      el.style.setProperty("--py", `${y.toFixed(2)}px`);
    };
    const onMove = (e: PointerEvent) => {
      if (reduce.matches) return set(0, 0);
      const r = el.getBoundingClientRect();
      const dx = e.clientX - (r.left + r.width / 2);
      const dy = e.clientY - (r.top + r.height / 2);
      const d = Math.hypot(dx, dy) || 1;
      const m = Math.min(d, 260) / 260;
      set((dx / d) * m * 4.2, (dy / d) * m * 3.2);
    };
    const onLeave = () => set(0, 0);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerleave", onLeave);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  const iris = `iris-${uid}`;
  const glow = `glow-${uid}`;
  return (
    <a className="brand" href={href} aria-label="INFINITY-CHAPTER, inicio">
      <span className="brand-mark brand-eye" ref={eye} aria-hidden="true">
        <svg viewBox="0 0 64 64" className="brand-eye-svg" focusable="false">
          <defs>
            <radialGradient id={iris} cx="35%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#d8ef8a" />
              <stop offset="40%" stopColor="#7a9a42" />
              <stop offset="100%" stopColor="#2d4222" />
            </radialGradient>
            <filter id={glow} x="-20%" y="-20%" width="140%" height="140%">
              <feGaussianBlur stdDeviation="1.2" result="b" />
              <feMerge><feMergeNode in="b" /><feMergeNode in="SourceGraphic" /></feMerge>
            </filter>
          </defs>
          <g filter={`url(#${glow})`}>
            <path className="brand-eye-lid" d="M4 32C12.5 14 24 8 32 8s19.5 6 28 24c-8.5 18-20 24-28 24S12.5 50 4 32Z" />
            <path className="brand-eye-lid-line" d="M8 31c8-13 16.5-18 24-18s16 5 24 18" />
          </g>
          <g className="brand-eye-pupil">
            <circle cx="32" cy="32" r="11.5" fill={`url(#${iris})`} stroke="#24341d" strokeWidth="1.1" />
            <circle cx="32" cy="32" r="10.8" fill="none" stroke="#e6f0a8" strokeWidth=".7" opacity=".55" />
            <path d="M32 21.5v3M32 39.5v3M21.5 32h3M39.5 32h3M24.8 24.8l2.1 2.1M37.1 37.1l2.1 2.1M39.2 24.8l-2.1 2.1M26.9 37.1l-2.1 2.1" stroke="#d9e8a0" strokeWidth=".7" opacity=".45" />
            <circle cx="32" cy="32" r="5.4" fill="#182215" />
            <circle cx="32" cy="32" r="2.4" fill="#3a5a2a" opacity=".5" />
            <circle cx="34.8" cy="29" r="2.2" fill="#fffaf0" opacity=".95" />
            <circle cx="29.2" cy="35.4" r="1.05" fill="#fffaf0" opacity=".5" />
          </g>
          <path className="brand-eye-lash" d="M14 22l-3-4M24 15l-1.5-5M32 13V8M40 15l1.5-5M50 22l3-4" />
        </svg>
      </span>
      <span>Infinity-Chapter</span>
    </a>
  );
}
