"use client";

import Link from "next/link";
import { useAuth } from "./auth-provider";
import { Icon } from "./icon";

export function EditBookLink({ bookId }: { bookId: string }) {
  const { access } = useAuth();
  if (access !== "admin") return null;

  return (
    <Link className="primary-button" href={{ pathname: "/admin", query: { libro: bookId } }}>
      <Icon name="edit" /> Editar este libro
    </Link>
  );
}
