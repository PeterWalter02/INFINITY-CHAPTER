import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ForumThread } from "../../../../components/forum-thread";

export const metadata: Metadata = { title: "Conversación del foro · INFINITY-CHAPTER", robots: { index: false, follow: true } };

export default async function ForumThreadPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(id)) notFound();
  return <ForumThread key={id} id={id} />;
}
