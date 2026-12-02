export type Rol = 'ADMIN' | 'CONTADOR' | 'CAJERO';
export type Tema = 'light' | 'dark' | 'system';

export interface Usuario {
  id: number;
  username: string;
  nombre: string;
  rol: Rol;
  colegioId: number | null;
  colegio?: string | null;
  debeCambiarPassword: boolean;
  tema: Tema;
}

export interface LoginResponse {
  access_token: string;
  refresh_token: string;
  usuario: Usuario;
  /** Segundos de inactividad tras los que expira la sesión; el backend puede no enviarlo aún. */
  inactividad_seg?: number;
}

/** Inactividad máxima por defecto (30 min) si el servidor no indica otra. Único punto de definición. */
export const INACTIVIDAD_DEFECTO_SEG = 30 * 60;

export const ROL_LABEL: Record<Rol, string> = {
  ADMIN: 'Administrador',
  CONTADOR: 'Contador',
  CAJERO: 'Cajero',
};
