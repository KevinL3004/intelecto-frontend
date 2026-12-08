// node --test src/app/shared/ver-password.spec.ts   (Node >= 22.18)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ETIQUETA_VER_PASSWORD, tipoCampoPassword, tituloVerPassword } from './ver-password.ts';

describe('ojo de contraseña', () => {
  it('el input es password oculto y text visible', () => {
    assert.equal(tipoCampoPassword(false), 'password');
    assert.equal(tipoCampoPassword(true), 'text');
  });
  it('el nombre accesible es fijo y el tooltip describe la acción', () => {
    assert.equal(ETIQUETA_VER_PASSWORD, 'Mostrar contraseña');
    assert.equal(tituloVerPassword(false), 'Mostrar contraseña');
    assert.equal(tituloVerPassword(true), 'Ocultar contraseña');
  });
});
