import brandIcon from "../app/icon.svg";

export function Brand({ href = "#inicio" }: { href?: string }) {
  return (
    <a className="brand" href={href} aria-label="INFINITY-CHAPTER, inicio">
      <span className="brand-mark" aria-hidden="true" style={{ maskImage: `url("${brandIcon.src}")` }} />
      <span>Infinity-Chapter</span>
    </a>
  );
}
