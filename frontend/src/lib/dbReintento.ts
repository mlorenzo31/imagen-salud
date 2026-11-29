/**
 * Reintento al abrir una conexión con la BD. El plan gratuito de Supabase hiberna la base por inactividad y la
 * primera conexión expira mientras despierta. Solo se reintenta OBTENER la conexión, nunca una consulta ya enviada,
 * así que no hay riesgo de ejecutar algo dos veces.
 */

// 57P03: "the database system is starting up". ECONN*/ETIMEDOUT: red o servidor aún sin responder.
const CODIGOS = new Set(['57P03', 'ECONNRESET', 'ECONNREFUSED', 'ETIMEDOUT', 'EPIPE']);
const MENSAJES = /connection terminated|connection timeout|timeout exceeded when trying to connect|server closed the connection/i;

export function esErrorDeConexion(err: unknown): boolean {
  const e = err as { code?: string; message?: string } | null;
  if (!e) return false;
  if (e.code && CODIGOS.has(e.code)) return true;
  return MENSAJES.test(e.message ?? '');
}

const ESPERA_MS = 1500;
const esperar = () => new Promise<void>((r) => setTimeout(r, ESPERA_MS));

/** Abre la conexión; si falla por un error transitorio, espera un momento y lo intenta una vez más. */
export async function conectarConReintento<T>(conectar: () => Promise<T>, espera: () => Promise<void> = esperar): Promise<T> {
  try {
    return await conectar();
  } catch (err) {
    if (!esErrorDeConexion(err)) throw err;
    console.warn('BD no disponible al conectar; se reintenta una vez:', (err as Error).message);
    await espera();
    return conectar();
  }
}
