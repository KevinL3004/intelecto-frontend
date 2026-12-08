// node --test src/app/core/theme/tema-logica.spec.ts   (Node >= 22.18)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { etiquetaCambioTema, siguienteClaroOscuro } from './tema-logica.ts';

describe('botón de tema de auth', () => {
  it('desde oscuro pasa a claro y viceversa', () => {
    assert.equal(siguienteClaroOscuro(true), 'light');
    assert.equal(siguienteClaroOscuro(false), 'dark');
  });
  it('la etiqueta describe la acción destino', () => {
    assert.equal(etiquetaCambioTema(true), 'Cambiar a tema claro');
    assert.equal(etiquetaCambioTema(false), 'Cambiar a tema oscuro');
  });
});
