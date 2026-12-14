import { Icon } from "./icon";

export function Brand() {
  return (
    <a className="brand" href="#inicio" aria-label="INFINITY-CHAPTER, inicio">
      <span className="brand-mark"><Icon name="infinity" /></span>
      <span>Infinity-Chapter</span>
    </a>
  );
}
