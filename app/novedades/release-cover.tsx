"use client";

import Image from "next/image";
import { useState } from "react";
import { useCatalog } from "../../components/catalog-provider";
import { Icon } from "../../components/icon";
import type { GenreIcon } from "../../data/catalog";

export function ReleaseCover({ bookId, initialCover, icon }: { bookId: string; initialCover?: string; icon: GenreIcon }) {
  const { books } = useCatalog();
  const book = books.find(({ id }) => id === bookId);
  const src = book ? book.coverImage : initialCover;
  const [failedSrc, setFailedSrc] = useState<string>();
  const cover = src !== failedSrc ? src : undefined;

  return (
    <div className={`release-card-mark${cover ? " has-cover" : ""}`} aria-hidden="true">
      {cover ? <Image key={cover} src={cover} alt="" fill unoptimized onError={() => setFailedSrc(cover)} /> : <Icon name={icon} />}
    </div>
  );
}
