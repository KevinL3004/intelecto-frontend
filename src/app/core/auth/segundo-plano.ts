import { HttpContextToken } from '@angular/common/http';

/**
 * Marca las peticiones de fondo (polling) que no son actividad del usuario: no cuentan como
 * contacto con la API para el keepalive de la sesión.
 */
export const SEGUNDO_PLANO = new HttpContextToken<boolean>(() => false);
