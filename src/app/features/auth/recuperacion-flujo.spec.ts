// Pruebas con el runner integrado de Node (sin dependencias nuevas):
//   node --test src/app/features/auth/recuperacion-flujo.spec.ts   (Node >= 22.18)
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  cerrarSesionLocal,
  clasificarError,
  leerEnlace,
  limpiarUrl,
  MENSAJE_SOLICITUD,
  resultadoSolicitud,
} from './recuperacion-flujo.ts';
import { iguales, passwordSegura } from '../../shared/password.ts';

const err = (status: number, error: unknown = null) => ({ status, error });
const grupo = (nueva: string, confirmar: string) =>
  ({ get: (k: string) => ({ value: k === 'nueva' ? nueva : confirmar }) }) as never;

describe('lectura del token', () => {
  it('lee token y tipo del fragmento', () => {
    assert.deepEqual(leerEnlace({ hash: '#token=abc&tipo=bienvenida', search: '' }), {
      token: 'abc',
      tipo: 'bienvenida',
    });
  });
  it('ignora el token por query string', () => {
    assert.equal(leerEnlace({ hash: '', search: '?token=q&tipo=bienvenida' }).token, null);
    assert.deepEqual(leerEnlace({ hash: '#token=f', search: '?token=q&tipo=bienvenida' }), {
      token: 'f',
      tipo: 'recuperacion',
    });
  });
  it('tipo ausente o inválido cae en recuperacion', () => {
    assert.equal(leerEnlace({ hash: '#token=a', search: '' }).tipo, 'recuperacion');
    assert.equal(leerEnlace({ hash: '#token=a&tipo=otro', search: '' }).tipo, 'recuperacion');
  });
  it('sin token devuelve null', () => {
    assert.equal(leerEnlace({ hash: '', search: '' }).token, null);
    assert.equal(leerEnlace({ hash: '#token=%20', search: '' }).token, null);
  });
  it('limpia la URL con replaceState conservando el state', () => {
    const llamadas: unknown[][] = [];
    limpiarUrl(
      { state: { navigationId: 3 }, replaceState: (...a: unknown[]) => llamadas.push(a) } as never,
      '/restablecer-password',
    );
    assert.deepEqual(llamadas, [[{ navigationId: 3 }, '', '/restablecer-password']]);
  });
});

describe('solicitud de enlace', () => {
  it('tras 202 el mensaje es siempre el mismo y exacto', () => {
    const a = resultadoSolicitud();
    const b = resultadoSolicitud();
    assert.deepEqual(a, { estado: 'enviado', mensaje: MENSAJE_SOLICITUD });
    assert.deepEqual(a, b);
    assert.match(
      MENSAJE_SOLICITUD,
      /^Si los datos corresponden a una cuenta con correo registrado/,
    );
  });
  it('429, red y 5xx dan error con su tipo', () => {
    assert.deepEqual(resultadoSolicitud(err(429)), { estado: 'error', tipo: 'limite' });
    assert.deepEqual(resultadoSolicitud(err(0)), { estado: 'error', tipo: 'red' });
    assert.deepEqual(resultadoSolicitud(err(500)), { estado: 'error', tipo: 'inesperado' });
  });
});

describe('clasificación de errores al restablecer', () => {
  it('429 es límite', () => assert.equal(clasificarError(err(429)), 'limite'));
  it('status 0 es red', () => assert.equal(clasificarError(err(0)), 'red'));
  it('400 TOKEN_INVALIDO es enlace no válido', () =>
    assert.equal(clasificarError(err(400, { error: 'TOKEN_INVALIDO' })), 'tokenInvalido'));
  it('TOKEN_INVALIDO en `code` también se acepta (respaldo)', () =>
    assert.equal(clasificarError(err(400, { code: 'TOKEN_INVALIDO' })), 'tokenInvalido'));
  it('400 PASSWORD_DEBIL es error de mensaje (el token no se consume)', () =>
    assert.equal(
      clasificarError(err(400, { error: 'PASSWORD_DEBIL', message: 'Contraseña insegura' })),
      'mensaje',
    ));
  it('400 de política (sin código) conserva el mensaje del backend', () =>
    assert.equal(clasificarError(err(400, { message: 'Contraseña insegura' })), 'mensaje'));
  it('5xx y valores raros son inesperados', () => {
    assert.equal(clasificarError(err(500)), 'inesperado');
    assert.equal(clasificarError(undefined), 'inesperado');
    assert.equal(clasificarError('x'), 'inesperado');
  });
});

describe('validación', () => {
  it('iguales: coinciden y no coinciden', () => {
    assert.equal(iguales(grupo('Abc', 'Abc')), null);
    assert.deepEqual(iguales(grupo('Abc', 'Abd')), { distintas: true });
  });
  it('política: rechaza débil y acepta válida', () => {
    const v = passwordSegura();
    assert.ok(v({ value: 'corta1A' } as never)?.['password']);
    assert.ok(v({ value: 'intelecto-Seguro-2025' } as never)?.['password']);
    assert.equal(v({ value: 'Tr3nQuilo-Zorro-77' } as never), null);
  });
});

describe('éxito', () => {
  it('cierra la sesión local sin avisar al servidor', () => {
    const args: unknown[][] = [];
    cerrarSesionLocal({ logout: (...a: unknown[]) => void args.push(a) });
    assert.deepEqual(args, [[false]]);
  });
});
