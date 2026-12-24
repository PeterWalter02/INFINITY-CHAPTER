import type { Metadata } from "next";
import { ForumModeration } from "../../../../components/forum-moderation";

export const metadata: Metadata = { title: "Moderación del foro · INFINITY-CHAPTER", robots: { index: false, follow: false } };

export default function ForumModerationPage() {
  return <ForumModeration />;
}
