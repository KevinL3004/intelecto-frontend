/**
 * Lógica pura del botón de tema de las pantallas de auth (sin Angular, sin imports relativos:
 * las pruebas la cargan directamente con Node).
 */
export type TemaClaroOscuro = 'light' | 'dark';

/** El botón alterna siempre entre dos estados visibles, partiendo del tema efectivo. */
export function siguienteClaroOscuro(oscuro: boolean): TemaClaroOscuro {
  return oscuro ? 'light' : 'dark';
}

/** Texto de la acción (nombre accesible y tooltip): describe a qué tema se pasará. */
export function etiquetaCambioTema(oscuro: boolean): string {
  return oscuro ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro';
}
