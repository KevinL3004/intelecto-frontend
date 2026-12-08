# Especificación de UI: botón de tema solo icono en las pantallas de auth

Estado: Implementada (2026-12-07).
Alcance: `login.component.ts`, `recuperar-password.component.ts` (formulario), `restablecer-password.component.ts` (formulario). Sustituye el botón de texto "Cambiar tema" al final de cada tarjeta.
Principio: cero estilos nuevos; solo clases existentes de `src/styles.css` y utilidades de Tailwind.

## 1. Hallazgos que condicionan el diseño

1. `ThemeService.tema` es una señal de **tres estados** (`light | dark | system`) y `alternar()` cicla claro → oscuro → sistema. Con un icono de dos estados (sol/luna) el ciclo confunde: si el SO está en claro, pasar de "oscuro" a "sistema" cambia a claro y luego el siguiente clic a "claro" no cambia nada visible.
2. El servicio **no expone el tema efectivo** (si finalmente se pinta oscuro). `aplicar()` lo calcula pero solo hace `classList.toggle('dark')`. Leer la clase del DOM no es reactivo.
3. El shell (`shell.component.ts:131-137`) usa texto ("☀ Claro", "☾ Oscuro", "◐ Sistema") con `btn-ghost btn-sm`, `aria-label="Tema: ..."` y el ciclo de tres estados. No tiene SVG ni icono reutilizable.
4. `.card` es `rounded-xl border p-4` sin `relative` ni `overflow-hidden`; el formulario añade `p-6`. Hace falta `relative` en la tarjeta.
5. `:focus-visible` global ya dibuja `ring-2 ring-accent-500 ring-offset-2`. No hay que definir foco propio.
6. `restablecer-password` y `recuperar-password` tienen varias tarjetas (éxito, enlace no válido). Hoy solo la del **formulario** lleva el botón de tema; se mantiene así.

## 2. Cambio mínimo en `ThemeService` (decisión recomendada)

Añadir, sin tocar `alternar()` (el shell lo sigue usando):

- `readonly oscuro = signal(false)`, actualizada al final de `aplicar()` con el mismo booleano `dark` que ya se calcula. Es reactiva, incluso cuando cambia el esquema del SO en modo `system` (el listener ya llama a `aplicar()`).
- `alternarClaroOscuro()`: `this.set(this.oscuro() ? 'light' : 'dark')`. Alterna siempre entre dos estados visibles. Guarda la preferencia explícita (efecto aceptable: sale de "sistema"; el usuario puede volver a "sistema" desde el shell tras iniciar sesión).

Alternativa descartada: usar `alternar()` con icono de tres estados (sol/luna/mitad). Más complejo y el usuario de login pide un solo gesto claro. Si el CTO prefiere no tocar el servicio, la única opción coherente es esta misma sin `alternarClaroOscuro`, aceptando el clic "muerto" descrito en el hallazgo 1; no se recomienda.

## 3. Posición

- La tarjeta (`<form class="card ...">`) añade `relative`.
- El botón: `absolute right-2 top-2` (8 px de margen). Con `p-6` (24 px) el botón de 40 px queda en la esquina sin tocar el borde redondeado (`rounded-xl` = 12 px; el botón se redondea con `rounded-lg` de `.btn`).
- Bloque del título (`<div>` con "INTELECTO" y `<h1>`): añadir `pr-10` (40 px) para que ningún texto pase bajo el botón.
- Comprobación a 360 px: tarjeta = 360 − 2×16 (padding de `p-4` del contenedor) = 328 px; área útil del título = 328 − 48 (p-6) − 40 (pr-10) = **240 px**. "Iniciar sesión" (`text-lg`, ≈ 115 px), "Recuperar contraseña" (≈ 175 px) y el título más largo, `textos.titulo` de restablecer (verificar el texto real), caben; si un título excede 240 px, ajusta línea (no se trunca). **No verificado en navegador**: el dev debe revisar a 360 px con Playwright.
- El botón de `type="button"` para que Enter en un campo no lo active.

## 4. Icono

Tamaño visual `h-5 w-5` (20 px). Se muestra el icono de **la acción destino**: es el patrón habitual y coincide con el `aria-label`.

- Tema actual oscuro (`theme.oscuro()` true): **sol** (acción: pasar a claro).
- Tema actual claro: **luna** (acción: pasar a oscuro).

Atributos comunes del `<svg>`: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`, `class="h-5 w-5"`, `aria-hidden="true"`, `focusable="false"`.

Luna (tema actual claro):

```html
<path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
```

Sol (tema actual oscuro):

```html
<circle cx="12" cy="12" r="4" />
<path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
```

(Geometría estilo Feather/Lucide, licencia MIT; se transcribe inline, sin dependencia.) El SVG inline en plantilla Angular cumple la CSP (`img-src 'self' data:` no interviene; no hay `<img>`, ni `style` en línea, ni `innerHTML`). Los dos `@if` van **dentro** del mismo `<button>` para que el elemento no se recree (ver §7).

## 5. Clases y estados

Botón: `class="btn-ghost absolute right-2 top-2 h-10 w-10 p-0"`.

- `btn-ghost` aporta borde transparente, `text-zinc-600 dark:text-zinc-400`, `hover:bg-zinc-100 dark:hover:bg-zinc-800`, `rounded-lg`, `transition-colors`, `inline-flex items-center justify-center`. Es el mismo estilo del botón de tema actual del shell: coherencia.
- `h-10 w-10 p-0`: las utilidades de Tailwind van en la capa `utilities`, posterior a `components`, y anulan el `px-4 py-2` de `.btn`. Sin `btn-sm` (su padding no aplica con `p-0`).
- Hover: fondo `zinc-100` / `zinc-800` (heredado). No cambiar el color del icono.
- Focus visible: ring de acento global (`:focus-visible` en `@layer base`); no añadir nada. El ring + offset ocupa ≈ 4 px, cabe dentro de los 8 px de margen y no se recorta (la tarjeta no tiene `overflow-hidden`; no añadirlo).
- Active: sin estilo extra (KISS). Disabled: no aplica.

## 6. Objetivo táctil

40×40 px (`h-10 w-10`), cumple WCAG 2.2 AA 2.5.8 (mínimo 24×24) y el objetivo pedido de 40. No hay controles vecinos a menos de 8 px (el título queda a la izquierda con `pr-10`). Si el CTO quiere 44 px (HIG), usar `h-11 w-11` y `pr-12`.

## 7. Accesibilidad

- **Nombre accesible dinámico**: `[attr.aria-label]="theme.oscuro() ? 'Cambiar a tema claro' : 'Cambiar a tema oscuro'"` y el mismo texto en `[attr.title]` (tooltip para ratón). Sin texto visible: el `aria-label` es el único nombre.
- **No usar `aria-pressed`**: el nombre ya cambia con el estado; combinar ambos duplica el anuncio.
- **Orden de tabulación**: el botón va **al final del DOM del formulario** (después de "¿Olvidó su contraseña?"), aunque visualmente esté arriba a la derecha. Decisión: el foco inicial es "Usuario" (`autofocus`) y el flujo principal (usuario → contraseña → Ingresar → olvidó) no debe interrumpirse por un control secundario; poner el botón primero obligaría a todos los usuarios de teclado y lector a pasar por él en cada visita. Contrapartida: desajuste visual/DOM leve (WCAG 2.4.3 se cumple: el orden es lógico y conserva el significado). En `recuperar-password` y `restablecer-password` también va el último.
- **Sin cambio de foco al alternar**: el `<button>` no se recrea; solo cambia el `@if` del SVG y los atributos. No llamar a `focus()` ni usar `@if` externo al botón. El foco permanece en el botón.
- **Anuncio del cambio**: el cambio de tema es visible; no se añade `aria-live`. El nuevo `aria-label` se lee al volver a enfocar.
- **Contraste (WCAG 1.4.11, 3:1 para iconos)**: el borde es transparente, así que solo cuenta el icono. Valores calculados con la fórmula WCAG a partir de la paleta Tailwind: `zinc-600` (#52525b) sobre `white` ≈ 7.6:1; sobre el hover `zinc-100` ≈ 6.9:1; `zinc-400` (#a1a1aa) sobre `zinc-950` (#09090b) ≈ 7.9:1; sobre el hover `zinc-800` ≈ 5.5:1. Todos ≥ 3:1. *No verificado con herramienta*: confirmar con axe/Lighthouse.
- Con `prefers-reduced-motion` no hay animaciones nuevas (solo `transition-colors` heredado).
- Lectores de pantalla: SVG con `aria-hidden`; el botón se anuncia como "Cambiar a tema oscuro, botón".

## 8. Componente compartido (recomendado)

Sí: extraer `src/app/shared/boton-tema.component.ts` (`selector: 'app-boton-tema'`), standalone, sin inputs. Motivo: el SVG (sol + luna), el `aria-label`, `title` y la lógica se repetirían en tres pantallas; un solo punto de cambio.

- Inyecta `ThemeService`, plantilla con el botón de §5 y los dos `@if` de §4, `(click)="theme.alternarClaroOscuro()"`, `ChangeDetectionStrategy.Eager` como el resto de componentes.
- **El posicionamiento queda fuera** del componente: el host recibe `class="absolute right-2 top-2"` desde cada pantalla (así es reutilizable en otro contexto). Alternativa más simple: el host del componente lleva esas clases vía `host: { class: 'absolute right-2 top-2' }`; aceptable porque solo se usa en tarjetas de auth.
- Uso en cada pantalla: `<app-boton-tema />` como último hijo del `<form class="card relative ...">`; eliminar el `<button>` de texto y, si queda sin uso, la inyección de `theme` en esos componentes (en `login` se sigue usando `theme.set` en `entrar()`).
- **Shell: no adoptarlo ahora.** El shell tiene ciclo de tres estados con etiqueta de texto ("Claro/Oscuro/Sistema") que informa al usuario autenticado; sustituirlo por un icono de dos estados quitaría la opción "Sistema". Queda fuera de alcance; si luego se quiere icono allí, se añade un input al componente.

## 9. Resumen de cambios para el desarrollador

1. `core/theme/theme.service.ts`: señal `oscuro` + `alternarClaroOscuro()`.
2. `shared/boton-tema.component.ts`: nuevo.
3. `login`, `recuperar-password` (form), `restablecer-password` (form): `relative` en la tarjeta, `pr-10` en el bloque del título, `<app-boton-tema />` al final del form en lugar del botón de texto.
4. `CLAUDE.md` del frontend: nota breve (botón de tema en auth = `app-boton-tema`; ThemeService expone `oscuro`) en el mismo commit.
5. Verificación visual a 360/768/1280 en claro y oscuro (foco por teclado, hover, título sin solape) y comprobación de que ningún componente rompe la CSP.
