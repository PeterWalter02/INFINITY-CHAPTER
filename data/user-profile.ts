import type { Session } from "@supabase/supabase-js";
import { supabase } from "./supabase-catalog";
import { coverExtension, maxCoverSize } from "./book-cover-files";

const profileTable = "profiles";
const avatarBucket = "profile-avatars";

export type UserProfile = {
  username: string | null;
  avatarPath: string | null;
};

function client() {
  if (!supabase) throw new Error("Falta configurar la conexión con Supabase.");
  return supabase;
}

export function validateUsername(value: string) {
  const username = value.trim();
  if (username.length < 3 || username.length > 24) {
    throw new Error("El nombre de usuario debe tener entre 3 y 24 caracteres.");
  }
  if (!/^[\p{L}\p{N}_.-]+$/u.test(username)) {
    throw new Error("El nombre solo permite letras, números, puntos, guiones y guiones bajos.");
  }
  return username;
}

export async function loadProfile(userId: string, signal: AbortSignal): Promise<UserProfile> {
  const { data, error } = await client().from(profileTable)
    .select("username, avatar_path")
    .eq("user_id", userId)
    .abortSignal(signal)
    .maybeSingle();
  if (error) throw new Error("No se pudo cargar el perfil. Inténtalo de nuevo en unos momentos.");
  return { username: data?.username ?? null, avatarPath: data?.avatar_path ?? null };
}

export function avatarUrl(path: string | null) {
  if (!path || !supabase) return null;
  return supabase.storage.from(avatarBucket).getPublicUrl(path).data.publicUrl;
}

async function uploadAvatar(userId: string, file: File) {
  const extension = coverExtension(file.type);
  if (!extension || file.size === 0 || file.size > maxCoverSize) {
    throw new Error("Elige una imagen JPG, PNG o WebP de hasta 5 MB.");
  }
  try {
    const bitmap = await createImageBitmap(file);
    bitmap.close();
  } catch {
    throw new Error("No se pudo abrir la imagen. Prueba con otro archivo.");
  }

  const path = `${userId}/${crypto.randomUUID()}.${extension}`;
  const { error } = await client().storage.from(avatarBucket).upload(path, file, { contentType: file.type });
  if (error) throw new Error("No se pudo subir la foto. Inténtalo de nuevo.");
  return path;
}

export async function saveProfile(session: Session, profile: UserProfile, avatarFile: File | null) {
  const username = validateUsername(profile.username ?? "");
  const db = client();
  let avatarPath = profile.avatarPath;

  const previousPath = avatarPath;
  const uploadedPath = avatarFile ? await uploadAvatar(session.user.id, avatarFile) : null;
  if (uploadedPath) avatarPath = uploadedPath;

  const values = { username, avatar_path: avatarPath, updated_at: new Date().toISOString() };
  const { error } = await db.from(profileTable).upsert({ user_id: session.user.id, ...values }, { onConflict: "user_id" });
  if (error) {
    if (uploadedPath) await db.storage.from(avatarBucket).remove([uploadedPath]);
    throw new Error("No se pudo guardar el perfil. Comprueba la conexión e inténtalo de nuevo.");
  }
  if (uploadedPath && previousPath) await db.storage.from(avatarBucket).remove([previousPath]);
  return { username, avatarPath };
}
