import type { SVGProps } from "react";
import { isPromotedGenre, promotedGenres, type PromotedGenreId } from "../data/promoted-genres";

const paths = {
  infinity: "M12 14c-2-3-3.5-5-6-5a3 3 0 1 0 0 6c2.5 0 4-2 6-5 2 3 3.5 5 6 5a3 3 0 1 0 0-6c-2.5 0-4 2-6 5Z",
  arrow: "M4 12h15m-6-6 6 6-6 6",
  northEast: "M6 18 18 6M8 6h10v10",
  left: "m15 6-6 6 6 6",
  right: "m9 6 6 6-6 6",
  search: "M15.5 15.5 20 20M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 0 1 13 0Z",
  user: "M20 20v-1a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v1m12-12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z",
  menu: "M4 6h16M4 12h16M4 18h16",
  close: "m6 6 12 12M18 6 6 18",
  pause: "M9 5v14m6-14v14",
  play: "M9 5v14l11-7Z",
  sparkles: "M12 2c0 6-4 10-10 10 6 0 10 4 10 10 0-6 4-10 10-10-6 0-10-4-10-10Zm7 0v5m-2.5-2.5h5",
  heart: "M20.5 13.2 12 21l-8.5-7.8C-1 8.6 5.7 2 10.3 6.4L12 8l1.7-1.6c4.6-4.4 11.3 2.2 6.8 6.8Z",
  key: "M14.4 10.5 5 20H2v-3l9.4-9.5m9.3 4a5 5 0 1 1-7.1-7.1 5 5 0 0 1 7.1 7.1Zm-2.5-4.6.1.1M7 15l2 2",
  orbit: "M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0ZM3 17c1.7 1.8 7 .1 12-3.4s8-7.8 6-9.6c-.7-.7-1.8-.8-3.2-.5M6.3 10.5C3.4 13.4 2 16 3 17Z",
  waves: "M2 7c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.3-2 4.5-2S18 7 20 7h2M2 13c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.3-2 4.5-2 2.5 2 4.5 2h2M2 19c2.2 0 2.2-2 4.5-2s2.3 2 4.5 2 2.3-2 4.5-2 2.5 2 4.5 2h2",
  bolt: "M13 2 4 14h7l-1 8 10-13h-7Z",
  moon: "M20.9 14.3A9 9 0 0 1 9.7 3.1a9 9 0 1 0 11.2 11.2Z",
  sun: "M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5",
  arch: "M3 21h18M5 21V10a7 7 0 0 1 14 0v11M9 21V10a3 3 0 0 1 6 0v11M3 14h6m6 0h6M3 17h6m6 0h6",
  leaf: "M19 4C9 4 4 9 5 15c.8 5 8 6 12 0 2-3 2-7 2-11ZM3 21l10-10",
  comedia: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18ZM8 14c1 1.4 2.3 2.5 4 2.5s3-1.1 4-2.5M9 9.5v.8m6-.8v.8",
  teatral: "M3 4h18M5 4v8c0 3 1.5 5.5 4 7m11-15v8c0 3-1.5 5.5-4 7M8 19h8M12 12v7M8 8c0 1.8 1.8 3 4 3s4-1.2 4-3",
  poetico: "M20 4c-5.5 0-10.5 2.5-13.5 6.5C4.2 13.5 3.4 17 3 20c3-.4 6.5-1.2 9.5-3.5 4-3 6.5-8 7.5-12.5ZM3 20l8-8",
  compass: "M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0ZM15.5 8.5l-2 5-5 2 2-5 5-2Z",
  community: "M14.75 8a2.75 2.75 0 1 1-5.5 0 2.75 2.75 0 0 1 5.5 0ZM6.5 10a2.25 2.25 0 1 0-3 2.1M17.5 10a2.25 2.25 0 1 1 3 2.1M7 20v-1a5 5 0 0 1 10 0v1M2 19a4 4 0 0 1 3.5-4M22 19a4 4 0 0 0-3.5-4",
  masks: "M3 5a14 14 0 0 0 10 0v5c0 3-2.2 5.6-5 6.3-2.8-.7-5-3.3-5-6.3V5Zm3 4h.3m3.4 0h.3m-3.6 2.5a2.2 2.2 0 0 0 3.2 0M15.5 10c1.8.2 3.6-.1 5.5-.7v5.3c0 3-2.1 5.7-5 6.4-1.8-.4-3.3-1.8-4.1-3.1m3.8-3.5h.2m2.8-.4h.2m-4.2 4a2.4 2.4 0 0 1 3.6-.3",
  bookmark: "M6 4h12v17l-6-4-6 4V4Zm3 4h6m-6 3h6",
  columns: "M2 9h20L12 3 2 9Zm2 11h16M2 22h20M6 12v5m6-5v5m6-5v5",
  brain: "M12 6a3 3 0 0 0-5.9-.5 3 3 0 0 0-2.1 4.7A3.5 3.5 0 0 0 6 16.7a3 3 0 0 0 6 0V6Zm0 0a3 3 0 0 1 5.9-.5 3 3 0 0 1 2.1 4.7 3.5 3.5 0 0 1-2 6.5 3 3 0 0 1-6 0M7 9a2 2 0 0 0 2 1.5m8-1.5a2 2 0 0 1-2 1.5M7 15c0-.9.4-1.5 1-2m9 2c0-.9-.4-1.5-1-2",
  rocket: "M14 4c3.5.5 5.5 2.5 6 6-2 2.5-4.8 4.5-8 6l-2 4-2.5-2.5L5 20l2.5-2.5L5 15l4-2c1.5-3.2 3.5-6 5-9Zm-1.5 4.5.1.1M8.5 12 5 11c-.5 1.7-.5 3.3 0 5m7-1 1 3.5c-1.7.5-3.3.5-5 0",
  star: "m12 2 2.9 6.4 7.1.8-5.3 4.8 1.4 7-6.1-3.5L5.9 21l1.4-7L2 9.2l7.1-.8Z",
  check: "m5 12 4 4L19 6",
  book: "M12 6C9 3 5 3 2 4v15c3-1 7-1 10 2 3-3 7-3 10-2V4c-3-1-7-1-10 2Zm0 0v15",
  edit: "m15 5 4 4M4 20l5-1 11-11a2.8 2.8 0 0 0-4-4L5 15l-1 5Z",
  plus: "M12 5v14M5 12h14",
  trash: "M3 6h18M9 6V3h6v3m4 0-1 14H6L5 6m5 4v6m4-6v6",
};

export function Icon({ name, ...props }: SVGProps<SVGSVGElement> & { name: keyof typeof paths | "rainbow" | PromotedGenreId }) {
  const emoji = name === "rocket" ? "🚀" : isPromotedGenre(name) ? promotedGenres[name].emoji : undefined;
  if (emoji) {
    return (
      <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20" {...props}>
        <text x="12" y="18" textAnchor="middle" fontSize="18" fontFamily={'"Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif'}>{emoji}</text>
      </svg>
    );
  }
  return (
    <svg aria-hidden="true" focusable="false" viewBox="0 0 24 24" width="20" height="20"
      fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round" {...props}>
      {name === "rainbow" ? [11, 9.2, 7.4, 5.6, 3.8, 2].map((radius, index) => (
        <path key={radius} d={`M${12 - radius} 17a${radius} ${radius} 0 0 1 ${2 * radius} 0`}
          stroke={`var(--pride-arc-${index + 1})`} strokeWidth="1.5" />
      )) : !isPromotedGenre(name) && <path d={paths[name]} />}
    </svg>
  );
}
