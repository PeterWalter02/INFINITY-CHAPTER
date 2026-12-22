import { createClient } from "@supabase/supabase-js";
import type { AdminUser, AdminUsersPage } from "../../../../data/admin-users";

const headers = { "Cache-Control": "private, no-store" };
const pageSize = 25; // Keep in sync with admin_list_users.
const userIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

function errorResponse(error: string, status: number) {
  return Response.json({ error }, { status, headers });
}

async function usersRpc<T>(request: Request, name: string, args: Record<string, string | number>) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ") || authorization.length > 16384) {
    return { error: errorResponse("Inicia sesión con una cuenta de administración.", 401) };
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  try {
    if (!url || !apikey) throw new Error("Supabase unavailable");
    // The RPCs authorize against the caller's session in PostgreSQL.
    const response = await fetch(new URL(`/rest/v1/rpc/${name}`, url), {
      method: "POST",
      headers: { authorization, apikey, "content-type": "application/json" },
      body: JSON.stringify(args),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(6000),
    });
    if (response.status === 401) return { error: errorResponse("Tu sesión no es válida. Vuelve a iniciar sesión.", 401) };
    if (response.status === 403) return { error: errorResponse("Esta cuenta no tiene acceso a la gestión de usuarios.", 403) };
    if (response.status === 404) {
      const body = await response.json().catch(() => null);
      if (body?.code === "PGRST202") {
        return { error: errorResponse("Falta aplicar la migración de esta función en Supabase.", 503) };
      }
    }
    if (!response.ok) throw new Error("Users RPC unavailable");
    return { data: await response.json() as T, url };
  } catch {
    return { error: errorResponse("No se pudo consultar el registro de usuarios. Inténtalo de nuevo.", 503) };
  }
}

export async function GET(request: Request) {
  const rawPage = new URL(request.url).searchParams.get("page") ?? "1";
  const page = Number(rawPage);
  if (!/^[1-9]\d{0,4}$/.test(rawPage) || page > 10000) return errorResponse("Página no válida.", 400);

  const result = await usersRpc<AdminUser[]>(request, "admin_list_users", { page_number: page });
  if (result.error) return result.error;
  return Response.json({ users: result.data.slice(0, pageSize), page, hasNext: page < 10000 && result.data.length > pageSize } satisfies AdminUsersPage, { headers });
}

export async function PATCH(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !userIdPattern.test(id)) return errorResponse("Identificador de usuario no válido.", 400);
  const result = await usersRpc<string>(request, "admin_grant_role", { target_user_id: id });
  if (result.error) return result.error;
  if (result.data === "not_found") return errorResponse("La cuenta ya no existe.", 404);
  if (result.data === "unconfirmed") return errorResponse("La cuenta debe confirmar su correo antes de recibir permisos de administración.", 409);
  if (result.data !== "granted") return errorResponse("No se pudieron conceder los permisos de administración.", 503);
  return new Response(null, { status: 204, headers });
}

export async function DELETE(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  if (!id || !userIdPattern.test(id)) return errorResponse("Identificador de usuario no válido.", 400);
  const result = await usersRpc<string>(request, "admin_user_deletion_status", { target_user_id: id });
  if (result.error) return result.error;
  if (result.data === "protected") return errorResponse("Las cuentas administradoras están protegidas.", 409);
  if (result.data === "not_found") return errorResponse("La cuenta ya no existe.", 404);
  if (result.data !== "allowed") return errorResponse("No se pudo verificar que la cuenta se puede eliminar.", 503);

  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!secret) return errorResponse("La eliminación de usuarios todavía no está configurada en el servidor.", 503);

  const signal = AbortSignal.timeout(12000);
  try {
    const server = createClient(result.url, secret, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      global: { fetch: (input, init) => fetch(input, { ...init, redirect: "error", signal }) },
    });
    const avatars = server.storage.from("profile-avatars");
    const prefix = id.toLowerCase();
    // Storage objects must be removed through the Storage API before deleting their owner in Auth.
    for (let batch = 0; batch <= 5; batch++) {
      const { data: files, error } = await avatars.list(prefix, { limit: 100 });
      if (error) throw error;
      const paths = files.filter((file) => file.id).map((file) => `${prefix}/${file.name}`);
      if (!paths.length) {
        const { error: deletionError } = await server.auth.admin.deleteUser(prefix);
        if (deletionError?.status === 404) return errorResponse("La cuenta ya no existe.", 404);
        if (deletionError) throw deletionError;
        return new Response(null, { status: 204, headers });
      }
      if (batch === 5) break;
      const { error: removalError } = await avatars.remove(paths);
      if (removalError) throw removalError;
    }
  } catch {
    // Never return Supabase errors, which may contain private account or infrastructure data.
  }
  return errorResponse("No se pudo completar la eliminación. Actualiza el registro e inténtalo de nuevo.", 503);
}
