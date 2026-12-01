/**
 * Tablas en celular: el CSS (styles.css, "Tablas apiladas") muestra cada fila como una tarjeta con
 * "Etiqueta: valor". Las etiquetas salen del encabezado de la misma tabla: aquí se copian a cada
 * celda como atributo data-label. Funciona con todas las tablas `.table`, también las que se
 * agregan o cambian después (un solo observador para todo el sitio).
 */
export function etiquetarTablas(raiz: HTMLElement): () => void {
  let pendiente = false;

  const etiquetar = () => {
    pendiente = false;
    for (const tabla of Array.from(raiz.querySelectorAll<HTMLTableElement>('table.table'))) {
      const titulos = Array.from(tabla.querySelectorAll('thead th')).map((th) =>
        (th.textContent ?? '').replace(/\s+/g, ' ').trim(),
      );
      if (!titulos.length) continue;
      for (const fila of Array.from(tabla.querySelectorAll('tbody tr, tfoot tr'))) {
        let col = 0;
        for (const celda of Array.from(fila.children) as HTMLTableCellElement[]) {
          const titulo = celda.colSpan > 1 ? '' : (titulos[col] ?? '');
          // Solo se escribe si cambió: evita disparar el observador en un ciclo.
          if (celda.getAttribute('data-label') !== titulo) celda.setAttribute('data-label', titulo);
          col += celda.colSpan || 1;
        }
      }
    }
  };

  const programar = () => {
    if (pendiente) return;
    pendiente = true;
    requestAnimationFrame(etiquetar);
  };

  const obs = new MutationObserver(programar);
  obs.observe(raiz, { childList: true, subtree: true, characterData: true });
  programar();
  return () => obs.disconnect();
}
