import type { Metadata } from "next";
import { ForumIndex } from "../../../components/forum-index";

export const metadata: Metadata = {
  title: "Foro de lectores · INFINITY-CHAPTER",
  description: "Conversaciones de la comunidad sobre libros y recomendaciones de lectura.",
};

export default function ForumPage() {
  return <ForumIndex />;
}
