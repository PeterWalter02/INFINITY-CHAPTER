import { Icon } from "./icon";

export function Brand({ href = "#inicio" }: { href?: string }) {
  return (
    <a className="brand" href={href} aria-label="INFINITY-CHAPTER, inicio">
      <span className="brand-mark"><Icon name="infinity" /></span>
      <span>Infinity-Chapter</span>
    </a>
  );
}
