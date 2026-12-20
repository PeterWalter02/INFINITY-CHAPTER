export async function checkAdminRequest(request: Request) {
  const authorization = request.headers.get("authorization");
  if (!authorization?.startsWith("Bearer ") || authorization.length > 16384) {
    return Response.json({ error: "Inicia sesión con una cuenta de administración." }, { status: 401 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const apikey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  try {
    if (!url || !apikey) throw new Error("Falta configurar Supabase.");
    const response = await fetch(new URL("/rest/v1/rpc/can_edit_catalog", url), {
      method: "POST", headers: { authorization, apikey, "content-type": "application/json" }, body: "{}",
      cache: "no-store", redirect: "error", signal: AbortSignal.timeout(6000),
    });
    if (response.status === 401 || response.status === 403 || (response.ok && await response.json() !== true)) {
      return Response.json({ error: "Tu cuenta no tiene acceso a esta función de administración." }, { status: 403 });
    }
    if (!response.ok) throw new Error("No se pudo verificar el permiso.");
  } catch {
    return Response.json({ error: "No se pudo comprobar el permiso de administración. Inténtalo de nuevo." }, { status: 503 });
  }
}
