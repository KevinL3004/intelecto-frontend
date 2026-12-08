/** Lógica pura del botón de ojo (sin Angular ni imports relativos: se prueba con `node --test`). */
export const ETIQUETA_VER_PASSWORD = 'Mostrar contraseña';

/** Tipo del input según si la contraseña está visible. */
export function tipoCampoPassword(visible: boolean): 'text' | 'password' {
  return visible ? 'text' : 'password';
}

/** Tooltip: describe la acción. El nombre accesible es fijo y el estado lo da `aria-pressed`. */
export function tituloVerPassword(visible: boolean): string {
  return visible ? 'Ocultar contraseña' : 'Mostrar contraseña';
}
