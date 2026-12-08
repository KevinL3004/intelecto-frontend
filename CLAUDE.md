# Ventas Intelecto — Web

Contexto compartido entre Claude en VS Code y el proyecto VENTAS INTELECTO en claude.ai. Kevin escribe en español: responde, comenta el código, escribe textos de interfaz y commits en español.

## Producto
- Sistema de Ventas Intelecto (SVI): venta de libros escolares por colegio en un POS de caja, con turnos, inventario, traslados, pedidos, becas, combos, comprobantes y reportes.
- Cliente freelance: Intelecto (Guatemala). Moneda quetzal (Q, `quetzal.pipe.ts`).
- Roles: `ADMIN`, `CONTADOR`, `CAJERO` (el cajero solo ve su colegio). Menú por rol en `layout/menu.ts`.
- Fase 2 (preparada, apagada): portal de clientes, pagos en línea y FEL.
- Proyecto independiente de SIPAE y DentApp (no mezclar código ni convenciones).
- Si un requisito no está definido, pregunta antes de inventarlo.

## Repositorios
- `intelecto-frontend` (este): web en Angular.
- `intelecto-backend`: API NestJS 12 + TypeORM + PostgreSQL 16, prefijo `/api/v1`; la BD vive en su carpeta `db/`.

## Stack
Angular 22 standalone (sin SSR), Tailwind CSS 3 (`darkMode: 'class'`), TypeScript 6, Prettier. Node 22 (`.nvmrc`; Angular 22.3 exige mínimo 22.22.3: en Cloudflare fija `NODE_VERSION` en las Build variables).
Producción: Cloudflare Workers, solo estáticos (`wrangler.jsonc`, SPA con `not_found_handling`). `API_URL` va en **Build variables**.

## Comandos
```bash
npm ci --ignore-scripts
npm start                    # http://localhost:4200 (API en http://localhost:3000)
npm run lint                 # prettier --check
npm run format
npm run build
node --test src/app/features/auth/recuperacion-flujo.spec.ts src/app/core/theme/tema-logica.spec.ts src/app/shared/ver-password.spec.ts   # pruebas unitarias (runner de Node >= 22.18, sin dependencias; no hay `npm test`)
npm run build:cloudflare     # escribe API_URL en environment.prod.ts y en la CSP de public/_headers
```
CI (`.github/workflows/ci.yml`, Node 24): `npm ci --ignore-scripts`, `npm audit --audit-level=moderate`, lint y build. Deja todo en verde antes de abrir un PR.

## Estructura
- `src/app/core/<area>/`: servicios de API (`*.api.ts`), auth (guards, interceptor, inactividad), tema, toasts/avisos.
- `src/app/features/<area>/`: pantallas (admin, catalogo, inventario, pos, turnos, ventas, reportes, auth, inicio).
- `src/app/layout/`: `shell.component.ts` y `menu.ts`.
- `src/app/shared/`: componentes y utilidades reutilizables (gráficas, select de colegio, `password.ts`).
- `src/styles.css`: clases base de UI. `public/_headers`: CSP.

## Recuperación de contraseña
- Rutas públicas `/recuperar-password` (pide el enlace; mensaje genérico idéntico exista o no la cuenta) y `/restablecer-password` (fija la nueva). API en `core/auth/recuperacion.api.ts` (`POST /auth/recuperar` → 202, `POST /auth/restablecer` → 204; 400 con `error: 'TOKEN_INVALIDO'` (enlace inválido) o `'PASSWORD_DEBIL'` (política; el token no se consume), 429 límite).
- Enlace del correo: `/restablecer-password#token=...&tipo=recuperacion|bienvenida`. El token va solo en el fragmento (la query se ignora y se borra), se guarda solo en memoria y se borra de la URL al abrir. Recargar la página = "Enlace no válido".
- Lógica sin Angular en `features/auth/recuperacion-flujo.ts` (con su `.spec.ts`; sin imports relativos para que Node la cargue). `iguales` vive en `shared/password.ts`. `public/_headers` pone `no-store` y `noindex` a `/restablecer-password`.
- Spec: `docs/specs/recuperacion-password.md`.

## Botón de tema en pantallas de auth
- Login, recuperar y restablecer (formulario) usan `shared/boton-tema.component.ts` (`<app-boton-tema />`): solo icono, esquina superior derecha de una tarjeta `relative`, último hijo del form (el título lleva `pr-10`). Alterna claro/oscuro con `ThemeService.alternarClaroOscuro()` según la señal `oscuro` (tema efectivo). El shell sigue con `alternar()` de tres estados. Lógica pura en `core/theme/tema-logica.ts`. Spec: `docs/specs/icono-tema-auth.md`.

## Ver/ocultar contraseña
- `shared/boton-ver-password.component.ts` (`<app-boton-ver-password controla="id" [(visible)]="ver" />`): ojo de 32 px incrustado dentro del input, a la derecha y centrado (contenedor `relative` solo alrededor del input; el input lleva `pr-10`), tras el input en el DOM. `aria-label` fijo + `aria-pressed`; lógica pura en `shared/ver-password.ts`. Usado en login, restablecer (un ojo para nueva y confirmar) y cambiar-password (uno en actual y otro en nueva+confirmar). Se vuelve a ocultar al enviar. Spec: `docs/specs/ver-password.md`.

## Reglas
- **KISS** y estilo minimalista, botones outline. Modo claro/oscuro con `ThemeService` (claro → oscuro → sistema).
- **No inventar estilos sueltos**: usa las clases de `src/styles.css` (`btn-primary`, `btn-secondary`, `btn-danger`, `btn-ghost`, `btn-sm`, `input`, `label`, `field-error`, `card`, `table`, `badge-ok/warn/off`, `money`). `btn-solid` solo para **Cobrar** en el POS. Color de acento en `tailwind.config.js` → `accent`.
- Nuevo mantenimiento: copia `features/admin/colegios` y agrega la ruta en `app.routes.ts` y en `layout/menu.ts`.
- **Seguridad**: CSP estricta (sin scripts en línea; por eso `public/tema.js` y `inlineCritical` desactivado). Nunca `innerHTML` ni `bypassSecurityTrust*`. Sesión en `sessionStorage`. El token solo va a la URL de la API.
- La política de contraseñas de `shared/password.ts` replica la del backend (manda el backend): si cambia allá, cámbiala aquí.
- Responsivo: las tablas deben verse bien en móvil (`core/ui/tablas-moviles.ts`).
- **Dependencias**: Dependabot solo propone versiones menores y parches (`.github/dependabot.yml`). Subir una versión mayor (TypeScript, Node, frameworks, ORM, Tailwind…) es una decisión de stack: se hace en su propio PR y se actualiza la sección Stack de este archivo.

## Mantener el contexto
Cuando se tome una decisión de producto o arquitectura (nueva pantalla, regla de negocio, cambio de stack, versión fijada), actualiza este `CLAUDE.md` en el mismo commit que la implementa. Si afecta al backend, actualiza también su `CLAUDE.md`. Mantenlo corto: lo que se deduce del código no va aquí.
