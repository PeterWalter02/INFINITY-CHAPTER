import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

// Permite ejecutar módulos TypeScript del proyecto directamente con Node 22.
registerHooks({
  resolve(specifier, context, next) {
    try {
      return next(specifier, context);
    } catch (error) {
      if (error.code !== "ERR_MODULE_NOT_FOUND" || !specifier.startsWith(".") || /\.[a-z]+$/i.test(specifier)) throw error;
      return next(`${specifier}.ts`, context);
    }
  },
});

for (const file of [".env.local", ".env"]) {
  const fullPath = path.resolve(process.cwd(), file);
  if (existsSync(fullPath)) process.loadEnvFile(fullPath);
}

const { createSupabaseBackfillPersistence, runCoverBackfill } = await import("../data/cover-backfill.ts");

function printHelp() {
  console.log(`Uso: node --disable-warning=ExperimentalWarning --disable-warning=MODULE_TYPELESS_PACKAGE_JSON --experimental-transform-types scripts/complete-covers.mjs [opciones]

Opciones:
  --dry-run           Simula la búsqueda y validación sin subir imágenes ni modificar Supabase (por defecto).
  --apply             Sube las portadas válidas al bucket book-covers y actualiza books.cover_image.
  --limit <n>         Procesa como máximo <n> libros sin portada.
  --book-id <uuid>    Procesa únicamente el libro con ese ID.
  -h, --help          Muestra esta ayuda.

Variables de entorno:
  NEXT_PUBLIC_SUPABASE_URL              URL del proyecto Supabase (obligatoria).
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY  Clave pública/anon de Supabase (obligatoria).
  SUPABASE_EDITOR_EMAIL                 Correo de la cuenta autorizada en private.catalog_editors (obligatoria con --apply).
  SUPABASE_EDITOR_PASSWORD              Contraseña de esa cuenta (obligatoria con --apply).
  OPEN_LIBRARY_CONTACT_EMAIL            Correo de contacto recomendado para Open Library.
  GOOGLE_BOOKS_API_KEY                  Opcional: respaldo de metadatos bibliográficos (sin descarga de imágenes).`);
}

function parseArgs(argv) {
  let dryRun = true;
  let limit;
  let bookId;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "-h" || arg === "--help") {
      printHelp();
      process.exit(0);
    } else if (arg === "--dry-run") {
      dryRun = true;
    } else if (arg === "--apply") {
      dryRun = false;
    } else if (arg === "--limit") {
      const value = Number(argv[++i]);
      if (!Number.isInteger(value) || value <= 0) {
        throw new Error("El valor de --limit debe ser un entero positivo.");
      }
      limit = value;
    } else if (arg === "--book-id") {
      const value = argv[++i]?.trim();
      if (!value || !/^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(value)) {
        throw new Error("El valor de --book-id debe ser un UUID válido.");
      }
      bookId = value;
    } else {
      throw new Error(`Opción no reconocida: ${arg}. Usa --help para ver las opciones.`);
    }
  }
  return { dryRun, limit, bookId };
}

async function main() {
  const options = parseArgs(process.argv.slice(2));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error("Faltan NEXT_PUBLIC_SUPABASE_URL o NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY en el entorno o en .env.local.");
  }

  const db = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const email = process.env.SUPABASE_EDITOR_EMAIL?.trim();
  const password = process.env.SUPABASE_EDITOR_PASSWORD;
  let signedIn = false;

  if (!options.dryRun && (!email || !password)) {
    throw new Error("Para ejecutar con --apply debes configurar SUPABASE_EDITOR_EMAIL y SUPABASE_EDITOR_PASSWORD con una cuenta autorizada de private.catalog_editors.");
  }

  try {
    if (email && password) {
      const { error: signInError } = await db.auth.signInWithPassword({ email, password });
      if (signInError) throw new Error(`No se pudo iniciar sesión en Supabase: ${signInError.message}`);
      signedIn = true;
      const { data: canEdit, error: rpcError } = await db.rpc("can_edit_catalog");
      if (rpcError || !canEdit) {
        throw new Error("La cuenta autenticada no tiene permiso de edición en private.catalog_editors.");
      }
    }

    console.log(options.dryRun
      ? "Modo simulación (--dry-run): no se subirán archivos ni se modificará Supabase."
      : "Modo aplicación (--apply): se subirán portadas válidas al bucket book-covers y se actualizará cover_image.");

    const summary = await runCoverBackfill(
      { ...options, log: (message) => console.log(message) },
      { persistence: createSupabaseBackfillPersistence(db) },
    );

    console.log("\nResumen:");
    console.log(`- Libros sin portada consultados: ${summary.totalMissing}`);
    if (summary.dryRun) {
      console.log(`- Portadas válidas listas para subir: ${summary.dryRunReady}`);
    } else {
      console.log(`- Portadas actualizadas: ${summary.updated}`);
    }
    console.log(`- Sin portada válida encontrada: ${summary.notFound}`);
    console.log(`- Omitidos (ya tenían portada): ${summary.skippedExisting}`);
    console.log(`- Errores: ${summary.errors}`);

    if (!summary.dryRun && summary.errors > 0) process.exitCode = 1;
  } finally {
    if (signedIn) await db.auth.signOut().catch(() => {});
  }
}

main().catch((error) => {
  console.error(`Error: ${error instanceof Error ? error.message : String(error)}`);
  process.exit(1);
});
