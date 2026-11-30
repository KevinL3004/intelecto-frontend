import { Rol } from '../core/auth/auth.models';
import { Avisos } from '../core/ui/avisos.service';

export interface MenuItem {
  label: string;
  ruta: string;
  /** Parámetros de consulta opcionales, p. ej. { pendientes: '1' }. */
  query?: Record<string, string>;
  /** Resaltar solo en la ruta exacta (p. ej. /pos no debe resaltarse en /pos/cierre). */
  exacto?: boolean;
  roles: Rol[];
  /** Contador de trabajo pendiente que se muestra junto a la opción. */
  aviso?: (a: Avisos) => number | undefined;
  /** Texto del aviso (tooltip y lector de pantalla). */
  avisoTexto?: string;
}

export interface MenuGrupo {
  titulo: string;
  items: MenuItem[];
  /** Prioridad de uso por rol (1 = lo que más usa). Ordena el menú de cada rol. */
  prioridad?: Partial<Record<Rol, number>>;
}

/**
 * Orden del menú para un rol (ya filtrado por permisos): Inicio siempre primero; luego los
 * grupos con submenú y al final las opciones sueltas, cada bloque por prioridad de uso del rol.
 */
export function ordenarMenu(grupos: MenuGrupo[], rol: Rol): MenuGrupo[] {
  const p = (g: MenuGrupo) => g.prioridad?.[rol] ?? 99;
  const inicio = grupos.filter((g) => g.titulo === 'General');
  const resto = grupos.filter((g) => g.titulo !== 'General');
  const porPrioridad = (a: MenuGrupo, b: MenuGrupo) => p(a) - p(b);
  return [
    ...inicio,
    ...resto.filter((g) => g.items.length > 1).sort(porPrioridad),
    ...resto.filter((g) => g.items.length === 1).sort(porPrioridad),
  ];
}

/** Agregar aquí cada módulo nuevo; el menú se filtra por rol automáticamente. */
export const MENU: MenuGrupo[] = [
  {
    titulo: 'General',
    items: [{ label: 'Inicio', ruta: '/inicio', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] }],
  },
  {
    titulo: 'Caja',
    prioridad: { CAJERO: 2, CONTADOR: 4, ADMIN: 5 },
    items: [
      {
        label: 'Punto de venta',
        ruta: '/pos',
        exacto: true,
        roles: ['ADMIN', 'CONTADOR', 'CAJERO'],
      },
      { label: 'Cierre de turno', ruta: '/pos/cierre', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] },
    ],
  },
  {
    titulo: 'Ventas',
    prioridad: { CAJERO: 1, CONTADOR: 1, ADMIN: 1 },
    items: [
      { label: 'Ventas', ruta: '/ventas', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] },
      {
        label: 'Entregas pendientes',
        ruta: '/ventas',
        query: { pendientes: '1' },
        roles: ['ADMIN', 'CONTADOR', 'CAJERO'],
        aviso: (a) => a.entregasPendientes,
        avisoTexto: 'ventas con libros por entregar',
      },
      {
        label: 'Turnos y cierres',
        ruta: '/turnos',
        roles: ['ADMIN', 'CONTADOR', 'CAJERO'],
        aviso: (a) => a.turnosPorValidar,
        avisoTexto: 'cierres por validar',
      },
    ],
  },
  {
    titulo: 'Reportes',
    prioridad: { CAJERO: 6, CONTADOR: 3, ADMIN: 3 },
    items: [{ label: 'Reportes', ruta: '/reportes', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] }],
  },
  {
    titulo: 'Catálogo',
    prioridad: { CAJERO: 3, CONTADOR: 6, ADMIN: 4 },
    items: [
      { label: 'Libros', ruta: '/catalogo/libros', roles: ['ADMIN', 'CONTADOR'] },
      { label: 'Precios', ruta: '/catalogo/precios', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] },
      { label: 'Combos', ruta: '/catalogo/combos', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] },
    ],
  },
  {
    titulo: 'Inventario',
    prioridad: { CAJERO: 5, CONTADOR: 2, ADMIN: 2 },
    items: [
      {
        label: 'Existencias',
        ruta: '/inventario',
        exacto: true,
        roles: ['ADMIN', 'CONTADOR', 'CAJERO'],
      },
      {
        label: 'Traslados',
        ruta: '/inventario/traslados',
        roles: ['ADMIN', 'CONTADOR'],
        aviso: (a) => (a.trasladosPorRecibir ?? 0) + (a.trasladosPorDespachar ?? 0),
        avisoTexto: 'traslados por despachar o recibir',
      },
      {
        label: 'Pedidos a proveedor',
        ruta: '/inventario/pedidos',
        roles: ['ADMIN', 'CONTADOR'],
        aviso: (a) => a.unidadesPorPedir,
        avisoTexto: 'libros vendidos por pedir al proveedor',
      },
    ],
  },
  {
    titulo: 'Clientes',
    prioridad: { CAJERO: 4, CONTADOR: 5, ADMIN: 6 },
    items: [
      { label: 'Personas y clientes', ruta: '/personas', roles: ['ADMIN', 'CONTADOR', 'CAJERO'] },
      { label: 'Alumnos', ruta: '/alumnos', roles: ['ADMIN', 'CONTADOR'] },
    ],
  },
  {
    titulo: 'Administración',
    prioridad: { CAJERO: 7, CONTADOR: 7, ADMIN: 7 },
    items: [
      { label: 'Usuarios', ruta: '/admin/usuarios', roles: ['ADMIN', 'CONTADOR'] },
      { label: 'Colegios', ruta: '/admin/colegios', roles: ['ADMIN', 'CONTADOR'] },
      { label: 'Cajas', ruta: '/admin/cajas', roles: ['ADMIN', 'CONTADOR'] },
      {
        label: 'Métodos de pago',
        ruta: '/admin/metodos-pago',
        roles: ['ADMIN', 'CONTADOR', 'CAJERO'],
      },
      { label: 'Becas', ruta: '/admin/becas', roles: ['ADMIN', 'CONTADOR'] },
      { label: 'Configuración', ruta: '/admin/configuracion', roles: ['ADMIN'] },
    ],
  },
];
