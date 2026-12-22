"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import type { AdminUser, AdminUsersPage } from "../data/admin-users";
import { supabase } from "../data/supabase-catalog";
import { AccountForm, SignOutButton } from "./account-form";
import { AdminNavigation } from "./admin-navigation";
import { useAuth } from "./auth-provider";
import { Icon } from "./icon";

const dateFormat = new Intl.DateTimeFormat("es-ES", { dateStyle: "short", timeStyle: "short" });

function DateCell({ value, fallback }: { value: string | null; fallback: string }) {
  return value ? <time dateTime={value}>{dateFormat.format(new Date(value))}</time> : fallback;
}

async function usersRequest(query: string, token: string, options: RequestInit) {
  const response = await fetch(`/api/admin/users?${query}`, {
    ...options, headers: { authorization: `Bearer ${token}` }, cache: "no-store",
  });
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    throw new Error(body?.error || "No se pudo completar la solicitud. Inténtalo de nuevo.");
  }
  return response;
}

function UsersTable({ token }: { token: string }) {
  const [page, setPage] = useState(1);
  const [version, setVersion] = useState(0);
  const [result, setResult] = useState<{
    page: number; version: number; data?: AdminUsersPage; error?: string;
  }>();
  const [pending, setPending] = useState<{ id: string; method: "DELETE" | "PATCH" }>();
  const [actionError, setActionError] = useState("");
  const [notice, setNotice] = useState("");
  const current = result?.page === page && result.version === version ? result : undefined;
  const data = current?.data;

  useEffect(() => {
    const controller = new AbortController();
    void usersRequest(`page=${page}`, token, { signal: controller.signal })
      .then(async (response) => {
        const data: AdminUsersPage = await response.json();
        if (controller.signal.aborted) return;
        if (data.users.length === 0 && page > 1) setPage(page - 1);
        else setResult({ page, version, data });
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setResult({ page, version, error: error instanceof Error ? error.message : "No se pudo cargar el registro." });
        }
      });
    return () => controller.abort();
  }, [page, token, version]);

  async function changeUser(user: AdminUser, method: "DELETE" | "PATCH") {
    const deleting = method === "DELETE";
    const label = user.email ?? user.username ?? user.id;
    const confirmation = deleting
      ? `¿Eliminar definitivamente la cuenta ${label} y su perfil? Esta acción no se puede deshacer.`
      : `¿Hacer administradora a la cuenta ${label}? Podrá editar el catálogo y gestionar usuarios, incluidos los permisos de administración.`;
    if (!window.confirm(confirmation)) return;
    setPending({ id: user.id, method });
    setActionError("");
    setNotice("");
    try {
      await usersRequest(`id=${encodeURIComponent(user.id)}`, token, { method });
      setNotice(deleting ? "Cuenta eliminada." : "Permisos de administración concedidos.");
      if (deleting && page > 1 && data?.users.length === 1) setPage(page - 1);
      setVersion((value) => value + 1);
    } catch (error) {
      setActionError(error instanceof Error ? error.message : "No se pudo completar la acción.");
    } finally {
      setPending(undefined);
    }
  }

  return (
    <section className="admin-panel" aria-labelledby="admin-users-table">
      <div className="admin-library-heading">
        <h2 id="admin-users-table">Cuentas registradas</h2>
        <button type="button" className="text-action" disabled={!current || Boolean(pending)} onClick={() => {
          setActionError("");
          setNotice("");
          setVersion((value) => value + 1);
        }}>Actualizar registro</button>
      </div>
      {notice && <p className="admin-note" role="status">{notice}</p>}
      {actionError && <p className="admin-error" role="alert">{actionError}</p>}
      {!current && <p role="status">Cargando el registro…</p>}
      {current?.error && <p className="admin-error" role="alert">{current.error}</p>}
      {data && (data.users.length === 0 ? <p>No hay cuentas registradas.</p> : (
        <>
          <div className="admin-users-scroll" role="region" aria-labelledby="admin-users-table" tabIndex={0}>
            <table className="admin-users-table" aria-label="Registro de cuentas">
              <thead><tr>
                <th scope="col">Cuenta</th><th scope="col">Registro</th><th scope="col">Último inicio de sesión</th><th scope="col">Acciones</th>
              </tr></thead>
              <tbody>
                {data.users.map((user) => (
                  <tr key={user.id}>
                    <th scope="row">
                      <strong>{user.username ?? user.email ?? user.id}</strong>
                      {user.username && user.email && <span>{user.email}</span>}
                      <small>{user.is_admin ? "Administración" : "Lector"}{user.email && !user.email_confirmed_at ? " · Correo sin confirmar" : ""}</small>
                    </th>
                    <td><DateCell value={user.created_at} fallback="Sin fecha" /></td>
                    <td><DateCell value={user.last_sign_in_at} fallback="Todavía no ha iniciado sesión" /></td>
                    <td>{user.is_admin ? <span>Cuenta protegida</span> : (
                      <div className="admin-user-actions">
                        {user.email_confirmed_at && <button type="button" className="text-action" disabled={Boolean(pending)}
                          aria-label={`Hacer administrador a ${user.email ?? user.username ?? user.id}`} onClick={() => void changeUser(user, "PATCH")}>
                          {pending?.id === user.id && pending.method === "PATCH" ? "Concediendo permisos…" : "Hacer administrador"}
                        </button>}
                        <button type="button" className="text-action admin-genre-delete" disabled={Boolean(pending)}
                          aria-label={`Eliminar a ${user.email ?? user.username ?? user.id}`} onClick={() => void changeUser(user, "DELETE")}>
                          {pending?.id === user.id && pending.method === "DELETE" ? "Eliminando…" : "Eliminar"}
                        </button>
                      </div>
                    )}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <nav className="admin-users-pagination" aria-label="Páginas del registro">
            <button type="button" className="text-action" disabled={page === 1 || Boolean(pending)} onClick={() => setPage(page - 1)}>Anterior</button>
            <span>Página {data.page}</span>
            <button type="button" className="text-action" disabled={!data.hasNext || Boolean(pending)} onClick={() => setPage(page + 1)}>Siguiente</button>
          </nav>
        </>
      ))}
    </section>
  );
}

export function AdminUsers() {
  const { session, access } = useAuth();

  return (
    <>
      <div className="admin-intro">
        <div>
          <p className="eyebrow section-kicker"><Icon name="user" /> ADMINISTRACIÓN</p>
          <h1 className="section-title">Registro de usuarios</h1>
          <p>Consulta quién ha creado una cuenta y cuándo inició sesión por última vez.</p>
        </div>
        <Link className="text-action" href="/#destacados"><Icon name="left" /> Volver al catálogo</Link>
      </div>
      {!supabase ? <p className="admin-error" role="alert">La conexión con Supabase todavía no está configurada.</p>
        : session === undefined ? <p className="admin-note" role="status">Comprobando la sesión…</p> : !session ? (
        <section className="admin-panel admin-login" aria-labelledby="admin-users-login">
          <h2 id="admin-users-login">Iniciar sesión</h2>
          <AccountForm mode="login" />
        </section>
      ) : (
        <>
          <div className="admin-note admin-session"><span>Sesión iniciada.</span><SignOutButton /></div>
          {access === "checking" && <p role="status">Comprobando permisos…</p>}
          {access === "reader" && <p className="admin-error" role="alert">Esta cuenta no está autorizada para gestionar usuarios.</p>}
          {access === "unavailable" && <p className="admin-error" role="alert">No se pudieron comprobar los permisos. Recarga la página para volver a intentarlo.</p>}
          {access === "admin" && <>
            <AdminNavigation current="users" />
            <UsersTable key={session.user.id} token={session.access_token} />
          </>}
        </>
      )}
    </>
  );
}
