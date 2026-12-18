import Image from "next/image";
import brandIcon from "../app/icon.svg";

export function Brand({ href = "#inicio" }: { href?: string }) {
  return (
    <a className="brand" href={href} aria-label="INFINITY-CHAPTER, inicio">
      <Image className="brand-mark" src={brandIcon} alt="" unoptimized />
      <span>Infinity-Chapter</span>
    </a>
  );
}
