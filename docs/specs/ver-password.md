# Especificación de UI: botón de ojo para ver/ocultar contraseña

Estado: Implementada (2026-12-07). Complementa `docs/specs/icono-tema-auth.md` (mismo patrón: componente compartido pequeño, SVG inline, solo clases existentes).
Alcance: `login.component.ts`, `restablecer-password.component.ts` y, recomendado, `cambiar-password.component.ts`.

## 1. Estado actual (verificado leyendo el código)

- `login`: **no tiene** casilla de mostrar contraseña; el campo `#p` es `type="password"` fijo. El orden ya es campos → Ingresar → "¿Olvidó su contraseña?"; `app-boton-tema` va al final del DOM pero es `absolute` arriba a la derecha.
- `restablecer-password`: casilla nativa `#ver` "Mostrar contraseñas" (~líneas 136-143) que alterna una señal `ver` y aplica `[type]="ver() ? 'text' : 'password'"` a `#nueva` y `#confirmar`.
- `cambiar-password`: tres campos (`#a` actual, `#n` nueva, `#c` confirmar), **sin** casilla ni forma de ver. Todos `type="password"` fijo.

## 2. Patrón común

> **Corrección (2026-12-07, usuario):** el ojo va **dentro del input, a la derecha, centrado en vertical**, no en la fila del label. El label conserva su altura normal. El contenedor `relative` envuelve solo al input y al botón (no al mensaje de error); el host es `absolute inset-y-0 right-1 flex items-center`, el botón mide 32×32 px y el input lleva `pr-10`. Lo descrito abajo sobre la "fila del label", `min-h-8`, `mb-0` y el coste de +12 px queda reemplazado por esto.

Estructura de cada campo con ojo:

```html
<div class="relative">
  <div class="flex min-h-8 items-center">   <!-- fila del label -->
    <label class="label req mb-0" for="p">Contraseña</label>
  </div>
  <input id="p" class="input" [type]="ver() ? 'text' : 'password'" ... />
  <app-boton-ver-password controla="p" [(visible)]="ver" />  <!-- DOM después del input -->
</div>
```

- El botón es `absolute right-0 top-0` (host del componente), de **32×32 px** (`h-8 w-8`), y queda alineado a la derecha en la fila del label. La fila tiene `min-h-8` para que quepan los 32 px; el label usa `mb-0` (las utilidades vencen a `.label`).
- Coste: la fila crece de ~20 px (label + `mb-1`) a 32 px, +12 px en ese campo. Se descartó el margen negativo (`-my-2`) porque el botón invadiría 4 px del input y su zona táctil se solaparía con él. Si el CTO quiere compactar, bajar a `h-6 w-6` (24 px, mínimo WCAG 2.5.8; la fila crece solo 4 px); no recomendado en móvil.
- Login, orden vertical final: Usuario → Contraseña (+ ojo en su fila) → avisos/error → **Ingresar** → **"¿Olvidó su contraseña?"** (último elemento del flujo). El icono de tema sigue `absolute right-2 top-2` de la tarjeta, sin cambios: se confirma que el ojo de la contraseña (fila del label, más abajo) y el de tema (esquina superior) no se solapan.

## 3. Icono

Se muestra el icono de **la acción**: ojo abierto cuando la contraseña está oculta (acción: mostrar) y ojo tachado cuando está visible (acción: ocultar). Atributos del `<svg>`: `viewBox="0 0 24 24"`, `fill="none"`, `stroke="currentColor"`, `stroke-width="2"`, `stroke-linecap="round"`, `stroke-linejoin="round"`, `class="h-5 w-5"` (20 px), `aria-hidden="true"`, `focusable="false"`.

Ojo (contraseña oculta):

```html
<path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
<circle cx="12" cy="12" r="3" />
```

Ojo tachado (contraseña visible):

```html
<path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24" />
<line x1="1" y1="1" x2="23" y2="23" />
```

(Geometría Feather/MIT, transcrita inline; sin dependencias ni `<img>`; cumple la CSP.) Los dos `@if` van dentro del mismo `<button>` para que el elemento no se recree.

Clases del botón: `btn-ghost h-8 w-8 p-0`, igual que el botón de tema: hover `zinc-100/800`, foco con el `:focus-visible` global, contraste del icono el mismo calculado en la spec de tema (≥ 5,5:1 en claro y oscuro; *no verificado con herramienta*).

## 4. Accesibilidad

- **Nombre y estado (decisión que se aparta de lo pedido)**: `aria-label` **fijo** "Mostrar contraseña" + `aria-pressed` (true cuando se ve). Motivo: `aria-pressed` ya expresa el estado; cambiar además la etiqueta hace que el lector diga "Ocultar contraseña, pulsado", ambiguo. Si el CTO prefiere etiqueta dinámica, quitar `aria-pressed` y usar "Mostrar contraseña" / "Ocultar contraseña": una u otra, **no ambas**. `title` dinámico ("Mostrar contraseña" / "Ocultar contraseña") para el tooltip.
- `aria-controls` con el id del input (en restablecer, dos ids separados por espacio: `"nueva confirmar"`).
- **Orden de tabulación: después del input** (el botón va tras el input en el DOM aunque se vea en la fila del label). Justificación: se escribe primero; el ojo es auxiliar y no debe interponerse entre el label y el campo ni en el flujo usuario → contraseña → Ingresar (el ojo añade una parada, inevitable y razonable). Ponerlo entre label y input obligaría a lectores de pantalla a pasar por él antes de escribir. El orden visual (arriba a la derecha) difiere levemente del DOM, igual que el botón de tema; el orden de foco sigue siendo lógico (WCAG 2.4.3).
- **Foco y cursor**: el botón es `type="button"` (Enter en el campo no lo activa). Al hacer clic con ratón, `(mousedown)="$event.preventDefault()"` evita que el botón robe el foco al input, de modo que el campo conserva foco, valor y posición del cursor. Con teclado el foco ya está en el botón y no se mueve. Cambiar `type` entre `password` y `text` conserva el valor (es el mismo `<input>`; no usar `@if` que lo recree). No llamar a `focus()`.
- **Seguridad**: `autocomplete` sin cambios (`current-password` en login y campo actual; `new-password` en nuevas y confirmar). Añadir a los inputs con ojo `spellcheck="false"` y `autocapitalize="none"` para que al mostrarse en texto el teclado móvil no autocorrija ni capitalice ni envíe la contraseña al corrector. **Volver a ocultar**: poner `ver.set(false)` al **iniciar** cada envío (`entrar()` y el submit de restablecer/cambiar), tanto si sale bien como mal, para que la contraseña no quede visible tras un 400/401 ni al navegar; el componente se destruye al salir de la pantalla, así que el estado nunca persiste. No guardar la preferencia en `localStorage`.
- No se anuncia el cambio con `aria-live` (el estado lo da `aria-pressed`).

## 5. Restablecer contraseña: un solo ojo

**Decisión: un solo ojo junto al label "Nueva contraseña", que controla `#nueva` y `#confirmar`.** Justificación (KISS): sustituye 1:1 la casilla actual, que ya controla ambos con una única señal `ver`; el usuario quiere comparar ambos campos, y verlos a la vez es precisamente la utilidad; un ojo por campo duplicaría controles y paradas de tabulación sin ganancia. El label "Confirmar contraseña" queda sin ojo. Se elimina el bloque de la casilla `#ver` y su label.

## 6. Componente compartido (recomendado)

Sí: `src/app/shared/boton-ver-password.component.ts` (`app-boton-ver-password`), standalone, `ChangeDetectionStrategy.Eager`.

- `controla = input.required<string>()` (id/ids para `aria-controls`); `visible = model(false)` (enlace con `[(visible)]` a la señal del padre).
- Host: `class: 'absolute right-0 top-0'` (como `app-boton-tema`, uso acotado a campos con `relative`).
- Plantilla: el `<button>` de §3-§4 con los dos `@if`.
- Se descarta una directiva: el SVG y los atributos ARIA hacen más natural un componente.
- Coste de uso por campo: la señal `ver` del padre (ya existe en restablecer), el `[type]` y el wrapper `relative`.

## 7. `cambiar-password`: aplicarlo en el mismo cambio (recomendado)

Sí. Es la pantalla a la que llega quien entra con contraseña temporal (`debeCambiarPassword`), justo tras el login; tener ojo en login y no aquí sería incoherente, y el coste es pequeño con el componente compartido. Diseño: dos señales: `verActual` (ojo en "Contraseña actual", controla `#a`) y `ver` (ojo en "Nueva contraseña", controla `#n` y `#c`, igual que restablecer). Es una ampliación de alcance sobre lo pedido (hoy no tiene casilla): confirmar con el usuario antes de implementarla.

## 8. Resumen para el desarrollador

1. Nuevo `shared/boton-ver-password.component.ts`.
2. `login`: wrapper `relative` + fila de label + ojo en Contraseña; `ver.set(false)` al inicio de `entrar()`.
3. `restablecer-password`: ojo junto a "Nueva contraseña" con `controla="nueva confirmar"`; eliminar casilla `#ver`; ocultar al enviar.
4. (Opcional recomendado) `cambiar-password` como §7.
5. `CLAUDE.md` del frontend: nota de una línea (`app-boton-ver-password`) en el mismo commit.
6. Verificar con Playwright a 360/768/1280 en claro y oscuro: alineación del ojo con el label, que no se solape con el icono de tema, foco por teclado y que el cursor se conserve al alternar. Validación a cargo de QA/UI.
