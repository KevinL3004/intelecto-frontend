/**
 * Lógica pura (sin Angular) de las pantallas de recuperación y establecimiento de contraseña.
 * Va aparte para poder probarla con `node --test` (el proyecto no tiene runner de componentes).
 * No agregar imports relativos: las pruebas cargan este archivo directamente con Node.
 */

export type TipoEnlace = 'recuperacion' | 'bienvenida';

export const RUTA_RESTABLECER = '/restablecer-password';

export const MENSAJE_SOLICITUD =
  'Si los datos corresponden a una cuenta con correo registrado, le enviamos un enlace. ' +
  'Revise su bandeja y la carpeta de spam. El enlace vence en pocos minutos.';
export const MENSAJE_LIMITE = 'Demasiados intentos, espere unos minutos.';
export const MENSAJE_INESPERADO = 'Ocurrió un error inesperado. Intente de nuevo.';

export interface EnlaceRestablecer {
  token: string | null;
  tipo: TipoEnlace;
}

/** Lee `token` y `tipo` solo del fragmento. La query se ignora (acaba en logs) y `limpiarUrl` la borra. */
export function leerEnlace(loc: { hash: string; search?: string }): EnlaceRestablecer {
  const fragmento = new URLSearchParams(loc.hash.replace(/^#/, ''));
  const token = (fragmento.get('token') ?? '').trim();
  const tipo = fragmento.get('tipo');
  return {
    token: token || null,
    tipo: tipo === 'bienvenida' ? 'bienvenida' : 'recuperacion',
  };
}

/** Quita token y tipo de la barra de direcciones y del historial (conserva el state del router). */
export function limpiarUrl(hist: Pick<History, 'replaceState' | 'state'>, ruta: string): void {
  hist.replaceState(hist.state, '', ruta);
}

export type TipoError = 'limite' | 'red' | 'tokenInvalido' | 'mensaje' | 'inesperado';

/** Clasifica un error HTTP (estructura de HttpErrorResponse) sin depender de Angular. */
export function clasificarError(e: unknown): TipoError {
  const r = (e ?? {}) as { status?: unknown; error?: { error?: unknown; code?: unknown } | null };
  if (r.status === 0) return 'red';
  if (r.status === 429) return 'limite';
  if (r.status === 400) {
    // El filtro del backend responde { statusCode, error, message }; `code` es solo respaldo.
    const codigo = r.error?.error ?? r.error?.code;
    return codigo === 'TOKEN_INVALIDO' ? 'tokenInvalido' : 'mensaje';
  }
  return 'inesperado';
}

export type ResultadoSolicitud =
  | { estado: 'enviado'; mensaje: string }
  | { estado: 'error'; tipo: Exclude<TipoError, 'tokenInvalido'> };

/**
 * Tras `POST /auth/recuperar`: cualquier 2xx muestra siempre el mismo mensaje, exista o no la
 * cuenta. Solo 429, red y errores del servidor cambian el resultado.
 */
export function resultadoSolicitud(error?: unknown): ResultadoSolicitud {
  if (error === undefined) return { estado: 'enviado', mensaje: MENSAJE_SOLICITUD };
  const t = clasificarError(error);
  return { estado: 'error', tipo: t === 'tokenInvalido' ? 'inesperado' : t };
}

/** Tras restablecer con éxito el backend revoca las sesiones: se limpia la local sin llamar a red. */
export function cerrarSesionLocal(auth: { logout(avisarServidor?: boolean): void }): void {
  auth.logout(false);
}
