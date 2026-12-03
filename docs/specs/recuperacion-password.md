# Especificación de UI: recuperación y establecimiento de contraseña

Estado: Implementada (2026-12-02).
Alcance: enlace "¿Olvidó su contraseña?" en login, pantalla A (solicitar enlace), pantalla B (establecer nueva contraseña).
Principio: cero estilos nuevos. Todo con las clases de `src/styles.css` y el patrón de `features/auth/login.component.ts` (tarjeta centrada `card w-full max-w-sm`).

## 1. Supuestos y puntos abiertos (confirmar con el CTO / backend)

1. Los endpoints aún no existen. Se asume (nombres a confirmar): `POST /auth/recuperar` `{ identificador }` y `POST /auth/restablecer` `{ token, nueva }`. Ambos son públicos y llevan throttle (429).
2. Respuestas esperadas de `/auth/restablecer`: 2xx = éxito; 400/404/410 con mensaje de token inválido, vencido o usado = estado "enlace no válido" (la UI no distingue entre los tres casos, para no dar pistas); 400 por política de contraseña = error en línea (el formulario se conserva); 429 = demasiados intentos.
3. No se asume un endpoint de "validar token" al abrir la página. La pantalla B no pregunta al servidor al cargar: el token se prueba al enviar. Si el backend ofrece validación previa, se puede mostrar "Enlace no válido" antes de pedir la contraseña; es opcional y evitaría que el usuario escriba para nada.
4. Ubicación del token (recomendado): en el **fragmento** (`/restablecer-password#token=...&tipo=recuperacion`). El fragmento no se envía al servidor ni a logs de Cloudflare ni en `Referer`. La query (`?token=`) NO se acepta (acaba en logs); si llega, se ignora y se borra de la URL. El backend/correo debe construir el enlace con el formato elegido.
5. `tipo` es solo cosmético (títulos y textos). Valores válidos: `bienvenida` y `recuperacion`. Cualquier otro valor o ausencia se trata como `recuperacion`. La seguridad no depende de él.
6. La regla "sin el nombre de usuario" de la política no se puede validar en cliente en pantalla B (no se conoce el usuario). El validador usa `passwordSegura()` sin argumento y el backend manda (devuelve 400 con mensaje, que se muestra en línea).
7. Para el enlace de bienvenida cuyo token venció, "Solicitar un enlace nuevo" lleva a la pantalla A. Se asume que el flujo de recuperación sirve también al usuario nuevo (tiene correo registrado). Si no es así, el texto de ayuda debe indicar "contacta al administrador".
8. Tono: **usted**, en coherencia con los mensajes existentes (`mensajeError`: "Intente de nuevo"). Los textos que vienen del backend se muestran tal cual.

## 2. Rutas

Archivo del router: `src/app/app.routes.ts`. Añadir **dos rutas de nivel superior, públicas (sin guards)**, junto a `login` y antes de la ruta `**`:

| Ruta | Componente (lazy) | Guards |
|---|---|---|
| `/recuperar-password` | `features/auth/recuperar-password.component.ts` -> `RecuperarPasswordComponent` | ninguno |
| `/restablecer-password` | `features/auth/restablecer-password.component.ts` -> `RestablecerPasswordComponent` | ninguno |

- Mismo patrón que `login`: `loadComponent: () => import('./features/auth/...').then((m) => m.X)`.
- No usar `authGuard` ni `ShellComponent`: no llevan menú.
- Si hay una sesión abierta al entrar a B (p. ej. admin que abre el enlace de otra cuenta), la pantalla funciona igual. Al éxito, el backend cierra todas las sesiones: llamar `auth.logout(false)` (limpia `sessionStorage` sin llamada de red) antes de mostrar el estado de éxito.
- Servicio de API: añadir los dos métodos en `core/auth/auth.service.ts` (o un `recuperacion.api.ts` en `core/auth/`, siguiendo la convención `*.api.ts`).
- **Interceptor** (`core/auth/auth.interceptor.ts`, constante `SIN_REINTENTO`): añadir `/auth/recuperar` y `/auth/restablecer`, para que un 401/refresh no dispare `expirada()` ni cierre sesión por estas llamadas.
- Cabeceras (`public/_headers`): para `/restablecer-password` añadir `Cache-Control: no-store` y `X-Robots-Tag: noindex`. La CSP actual (`default-src 'none'`, `font-src 'self'`) ya impide recursos de terceros; no relajarla. `Referrer-Policy: no-referrer` ya está.

## 3. Componentes y clases existentes a reutilizar

| Necesidad | Reutilizar | Dónde |
|---|---|---|
| Contenedor de pantalla | `<div class="flex min-h-screen items-center justify-center p-4">` + `card w-full max-w-sm space-y-4 p-6` | `features/auth/login.component.ts` |
| Marca + título | `<p class="text-sm font-semibold tracking-wide">INTELECTO</p>` + `h1.page-title` | login |
| Texto de ayuda | `.muted` | `styles.css` |
| Campo | `.label.req` + `.input` (+ `.input-error` al fallar) + `aria-required="true"` | `styles.css`, login |
| Error de campo | `.field-error` | `styles.css` |
| Botón principal | `btn-primary w-full` | login |
| Botón secundario | `btn-secondary` | `styles.css` |
| Enlaces como botón | `<a class="btn-ghost btn-sm w-full">` (mismo aspecto que "Cambiar tema") | `styles.css` |
| Política de contraseña | `AYUDA_PASSWORD`, `passwordSegura()`, `problemasPassword()` | `src/app/shared/password.ts` |
| Coincidencia de contraseñas | validador `iguales` (copiar la idea de `cambiar-password.component.ts`; si se usa en 2 sitios, extraer a `shared/password.ts`) | `features/auth/cambiar-password.component.ts` |
| Mensaje de error HTTP | `mensajeError()` | `core/http/api-error.ts` |
| Tema | `ThemeService.alternar()` botón "Cambiar tema" como en login | `core/theme/theme.service.ts` |

Único elemento nuevo: casilla "Mostrar contraseñas" (checkbox nativo con `label`, sin estilos nuevos; texto `text-sm`). No se crea componente compartido.

Reglas de contraseña (verificadas leyendo `intelecto-backend/src/common/utils/password.ts` y `modules/auth/dto/auth.dto.ts`, `CambiarPasswordDto.nueva` con `@PasswordSegura()`): mínimo 12 caracteres; máximo 72 bytes; mayúscula, minúscula y número; sin palabras comunes ni "intelecto"; sin el usuario (solo servidor aquí); sin 4 caracteres iguales seguidos. El frontend ya las replica en `shared/password.ts`; **no redefinirlas**.

## 4. Login: enlace "¿Olvidó su contraseña?"

Archivo: `src/app/features/auth/login.component.ts` (importar `RouterLink`).

Orden dentro del formulario: Usuario, Contraseña, [aviso/error], **Ingresar**, **¿Olvidó su contraseña?**, Cambiar tema.

```
+------------------------------+
| INTELECTO                    |
| Iniciar sesión               |
| Usuario *      [___________] |
| Contraseña *   [___________] |
| [        Ingresar          ] |
| [ ¿Olvidó su contraseña? ]|  <- <a routerLink="/recuperar-password" class="btn-ghost btn-sm w-full">
| [     Cambiar tema         ] |
+------------------------------+
```

Es un `<a>` (navega), no un `<button>`. Va después de "Ingresar" para no interponerse entre contraseña y envío con Tab.

## 5. Pantalla A: Recuperar contraseña (`/recuperar-password`)

### Layout (estado inicial)

```
+-------------------------------------------+
| INTELECTO                                 |
| Recuperar contraseña                      |
| Escriba su usuario o su correo y le      |  <- .muted
| enviaremos un enlace para crear una nueva |
| contraseña.                               |
|                                           |
| Usuario o correo electrónico *            |
| [_______________________________________] |
|                                           |
| [ aqui van errores (aria-live) ]          |
| [           Enviar enlace               ] |  btn-primary w-full
| [         Volver a iniciar sesión       ] |  <a btn-ghost btn-sm w-full routerLink="/login">
| [            Cambiar tema               ] |  btn-ghost btn-sm w-full
+-------------------------------------------+
```

### Textos exactos
- Título: `Recuperar contraseña`
- Ayuda: `Escriba su usuario o su correo electrónico y le enviaremos un enlace para crear una nueva contraseña.`
- Label: `Usuario o correo electrónico`
- Botón: `Enviar enlace` (cargando: `Enviando…`)
- Enlace: `Volver a iniciar sesión`
- Error de validación (vacío, tras tocar el campo o intentar enviar): `Escriba su usuario o correo electrónico.`
- Mensaje genérico de éxito (siempre el mismo, exacto): `Si los datos corresponden a una cuenta con correo registrado, le enviamos un enlace. Revise su bandeja y la carpeta de spam. El enlace vence en pocos minutos.`
- 429: `Demasiados intentos, espere unos minutos.`
- Red (status 0): `No hay conexión con el servidor. Intente de nuevo.` (el helper `mensajeError` devuelve "Intente"; usar el texto del helper por consistencia o ajustar el helper en todo el sistema, decisión del dev/CTO).
- Otro error (5xx): `Ocurrió un error inesperado. Intente de nuevo.`

### Campo
- `<input id="ident" class="input" type="text" formControlName="identificador" autocomplete="username" autocapitalize="none" spellcheck="false" maxlength="254" aria-required="true" autofocus>`.
- `type="text"` (no `email`): acepta ambos formatos y evita validación del navegador que filtre usuarios.
- Recortar espacios (`trim()`) al enviar. No validar formato de correo en cliente.
- Botón deshabilitado si el campo está vacío o mientras se envía (igual que login: `[disabled]="form.invalid || cargando()"`).

### Estados
| Estado | Comportamiento |
|---|---|
| Vacío / inicial | Campo con foco, botón "Enviar enlace" deshabilitado. |
| Validación | Campo tocado y vacío: `.input-error` + `.field-error` con `id="ident-error"`, `aria-describedby` en el input, `aria-invalid="true"`. |
| Cargando | Botón con `Enviando…`, deshabilitado, `aria-busy="true"` en el formulario; el campo queda `readonly`. |
| Éxito | El formulario se sustituye por el mensaje genérico dentro de la misma tarjeta (ver abajo). No se repite lo escrito por el usuario. Idéntico para cuenta existente, inexistente o sin correo. |
| Error 429 | Mensaje en `.field-error` bajo el campo (zona aria-live). Formulario conservado. Botón habilitado de nuevo (el backend limita). |
| Error de red / 5xx | Igual que 429 con su texto. Formulario conservado. |

Vista de éxito (misma tarjeta):

```
INTELECTO
Revise su correo                    <- h1.page-title (recibe foco, tabindex="-1")
Si los datos corresponden a una cuenta con correo registrado, le enviamos un enlace. Revise su bandeja y la carpeta de spam. El enlace vence en pocos minutos.   <- p dentro de role="status"
[      Volver a iniciar sesión      ]   <- a btn-primary w-full -> /login
[   Usar otro usuario o correo      ]   <- button btn-ghost btn-sm w-full (vuelve al formulario vacío)
```

Para no revelar existencia: sin diferencias de texto, de tiempo visible (no añadir animaciones distintas) ni de estado entre casos; no mostrar el identificador en pantalla.

## 6. Pantalla B: Establecer nueva contraseña (`/restablecer-password`)

### Lectura del token (obligatorio para seguridad)
1. En el **constructor** del componente (antes del primer render): leer `token` y `tipo` solo del fragmento (`window.location.hash`), guardarlos en campos privados/`signal` en memoria. Nunca en `localStorage`/`sessionStorage`, nunca en logs ni en mensajes de error.
2. Inmediatamente `history.replaceState(null, '', '/restablecer-password')` (sin token ni `tipo`; si se quiere conservar el título, guardar `tipo` en memoria). Evita que quede en la barra, en el historial y en `Referer`.
3. Consecuencia aceptada: si el usuario recarga (F5), el token ya no está y verá "Enlace no válido" con botón de solicitar uno nuevo. Documentar en el mensaje no es necesario.
4. Sin token (ruta abierta a mano): ir directo al estado "Enlace no válido" sin llamar al servidor.
5. No cargar recursos de terceros (ni fuentes, ni scripts, ni imágenes externas); la CSP lo bloquea de todos modos. El token solo va en el cuerpo del `POST` a la URL de la API.

### Variantes por `tipo`
| Elemento | `bienvenida` | `recuperacion` (por defecto) |
|---|---|---|
| Título (h1) | `Cree su contraseña` | `Restablecer contraseña` |
| Ayuda (.muted, antes de la regla) | `Le damos la bienvenida a INTELECTO. Cree la contraseña con la que ingresarás al sistema.` | `Elija una nueva contraseña para su cuenta.` |
| Botón enviar | `Crear contraseña` (cargando: `Guardando…`) | `Guardar contraseña` (cargando: `Guardando…`) |
| Título de éxito | `Contraseña creada` | `Contraseña actualizada` |

### Layout: estado válido (formulario)

```
+-------------------------------------------+
| INTELECTO                                 |
| Restablecer contraseña / Cree su contr.  |
| <ayuda por tipo>                          |
| Mínimo 12 caracteres, con mayúscula,      |  <- AYUDA_PASSWORD (.muted), id="pw-ayuda"
| minúscula y número. Sin palabras comunes, |
| el nombre del sistema ni el usuario.      |
|                                           |
| Nueva contraseña *                        |
| [_______________________________________] |
| Falta: ...                                |  <- .field-error (solo si dirty y hay problema)
| Confirmar contraseña *                    |
| [_______________________________________] |
| Las contraseñas no coinciden              |  <- .field-error (solo si dirty y distintas)
| [x] Mostrar contraseñas                   |
|                                           |
| [ error del servidor (aria-live) ]        |
| [        Guardar contraseña             ] |
| [            Cambiar tema               ] |
+-------------------------------------------+
```

Campos:
- Nueva: `<input id="nueva" class="input" type="password" autocomplete="new-password" aria-required="true" aria-describedby="pw-ayuda nueva-error" formControlName="nueva" autofocus>`; validadores `required` + `passwordSegura()`; mensaje `Falta: {errors.password}` igual que `cambiar-password.component.ts`.
- Confirmar: `id="confirmar"`, `autocomplete="new-password"`, `aria-required="true"`; error de grupo `distintas` con `Las contraseñas no coinciden`, mostrado cuando el campo está dirty.
- Mostrar/ocultar: un solo `<input type="checkbox" id="ver">` con `<label for="ver">Mostrar contraseñas</label>` que alterna `type` de ambos campos entre `password` y `text`. Se reinicia a oculto al volver a cargar la vista. Es nativo, operable con teclado (Espacio) y lo anuncia el lector de pantalla como casilla marcada/desmarcada.
- Longitud máxima: validar 72 bytes con `problemasPassword` (ya lo hace); no añadir `maxlength` que trunque en silencio.
- Botón: deshabilitado si `form.invalid || cargando()`.

### Estados
| Estado | Contenido | Foco |
|---|---|---|
| **Válido (formulario)** | Como arriba. | Campo "Nueva contraseña". |
| **Validación** | Mensajes `.field-error` por campo (con `.input-error`, `aria-invalid`, `aria-describedby`), solo tras interacción (dirty), igual que `cambiar-password`. | Sin mover foco mientras escribe. |
| **Enviando** | Botón `Guardando…` deshabilitado; campos `readonly`; `aria-busy="true"`. | Se mantiene. |
| **Error de política (400 del backend)** | Mensaje del backend en zona de error del formulario (p. ej. "Contraseña insegura: ..."). Formulario y valores conservados; foco al campo "Nueva contraseña". | Campo nueva. |
| **429** | `Demasiados intentos, espere unos minutos.` Formulario conservado. | No cambia. |
| **Red / 5xx** | `No hay conexión con el servidor. Intente de nuevo.` / `Ocurrió un error inesperado. Intente de nuevo.` Formulario conservado. | No cambia. |
| **Enlace no válido** (sin token, o respuesta de token inválido, vencido o usado) | Ver abajo. | Al h1 (`tabindex="-1"`). |
| **Éxito** | Ver abajo. | Al h1. |

Estado "Enlace no válido":

```
INTELECTO
Enlace no válido                         <- h1.page-title
El enlace no es válido, ya venció o ya fue usado. Solicite uno nuevo.   <- p role="alert"
[   Solicitar un enlace nuevo   ]        <- a btn-primary w-full -> /recuperar-password
[   Volver a iniciar sesión     ]        <- a btn-ghost btn-sm w-full -> /login
```

No distinguir vencido de usado (evita dar pistas). No mostrar el token.

Estado "Éxito" (tras `auth.logout(false)`):

```
INTELECTO
Contraseña actualizada / Contraseña creada   <- h1.page-title
recuperacion: Su contraseña se cambió correctamente. Por seguridad cerramos todas sus sesiones abiertas. Inicie sesión con su nueva contraseña.
bienvenida:   Su contraseña quedó creada. Ya puede iniciar sesión con su usuario y esta contraseña.
[       Ir a iniciar sesión      ]       <- a btn-primary w-full -> /login
```
El mensaje de éxito va en `<p role="status">`. No auto-redirigir (el usuario necesita leer el aviso de sesiones cerradas, y WCAG 2.2.1 evita redirecciones temporizadas).

## 7. Accesibilidad (WCAG 2.2 AA)

- **Etiquetas**: todo campo con `<label for>` visible; asterisco por `.label.req` más `aria-required="true"`. Placeholders no se usan para información (zinc-400 sobre blanco = 2.56:1, no cumple).
- **Anuncios**: una región persistente `<div aria-live="polite">` por pantalla para errores de envío (se rellena el texto, no se inserta/destruye el contenedor). `role="status"` para éxito y `role="alert"` solo para "Enlace no válido" (cambio brusco de estado). Errores de campo vinculados con `aria-describedby` + `aria-invalid`. Los mensajes no se pierden al re-render: el contenedor vive siempre en el DOM.
- **Foco**: al cargar, foco en el primer campo (`autofocus` como en login; verificar que funcione tras navegación SPA, si no, `focus()` en `ngAfterViewInit`). Al cambiar de estado (éxito, enlace no válido, "Revise su correo") mover el foco al `h1` con `tabindex="-1"`. Nunca atrapar foco. `:focus-visible` global ya da anillo accent-500 de 2px con offset (criterio 2.4.7 y 2.4.11 cumplidos al no estar tapado por ningún elemento fijo).
- **Orden de tabulación**:
  - A: campo, Enviar enlace, Volver a iniciar sesión, Cambiar tema. Éxito: Volver a iniciar sesión, Usar otro usuario o correo.
  - B: Nueva, Confirmar, Mostrar contraseñas, Guardar contraseña, Cambiar tema. Inválido: Solicitar un enlace nuevo, Volver a iniciar sesión. Éxito: Ir a iniciar sesión.
  - Enter envía el formulario desde cualquier campo.
- **Tamaño de objetivo (2.5.8, mín. 24x24 CSS px)**: `btn` (~36 px de alto) y `btn-sm` (~28 px) cumplen. La casilla nativa debe tener su `label` clicable con altura mínima de 24 px (`py-1` en el contenedor).
- **Autenticación accesible (3.3.8)**: permitir pegar y usar gestores de contraseñas (`autocomplete="new-password"`, `username`); no bloquear pegar en "Confirmar". Sin CAPTCHA cognitivo.
- **Entrada redundante (3.3.7)**: en errores del servidor, conservar los valores escritos.
- **Contraste** (calculado con la fórmula WCAG a partir de los tokens de Tailwind; *verificado por cálculo*, no medido en pantalla):

| Par | Ratio | Umbral | Resultado |
|---|---|---|---|
| `.muted`/label zinc-500 sobre blanco | 4.83 | 4.5 | Cumple |
| zinc-400 sobre zinc-950 (oscuro) | 7.76 | 4.5 | Cumple |
| `.field-error` rose-600 sobre blanco | 4.70 | 4.5 | Cumple |
| rose-400 sobre zinc-950 | 7.39 | 4.5 | Cumple |
| `btn-primary` accent-600 sobre blanco | 6.29 | 4.5 | Cumple |
| accent-400 sobre zinc-950 | 6.67 | 4.5 | Cumple |
| Anillo de foco accent-500 sobre blanco / zinc-950 | 4.47 / 4.45 | 3 | Cumple |
| Borde de `.input` zinc-300 sobre blanco | 1.48 | 3 (1.4.11) | **No cumple** (preexistente, también en login) |
| Borde de `.input` zinc-700 sobre zinc-950 | 1.91 | 3 | **No cumple** (preexistente) |

  El borde del campo no llega a 3:1, pero el campo se identifica además por su etiqueta y el anillo de foco; es un hallazgo del sistema de diseño existente, no de esta pantalla. Recomendación (fuera de alcance): subir el borde a zinc-500 / zinc-400 en `.input`.
- **Idioma**: `<html lang="es">` ya debería estar; verificar en `src/index.html`.
- **Título de documento**: asignar con `Title` de Angular: `Recuperar contraseña | INTELECTO`, `Restablecer contraseña | INTELECTO` / `Cree su contraseña | INTELECTO`.
- **Movimiento**: sin animaciones propias.

## 8. Responsive y tema oscuro

- Mismo contenedor que login: `min-h-screen`, centrado, `p-4` (16 px de margen lateral), `max-w-sm` (384 px). Funciona sin cambios en 360, 768 y 1280 px; no hay layout distinto por breakpoint. Sin scroll horizontal: textos largos con `break-words` solo si el dev lo ve necesario (el mensaje genérico es largo, pero fluye en columna).
- 360 px: tarjeta a ancho completo menos 32 px de margen; botones a ancho completo (`w-full`); objetivo táctil >= 36 px.
- Teclado móvil: campo A con `autocapitalize="none"`, `spellcheck="false"`, sin `inputmode` forzado (admite usuario o correo).
- Tema oscuro: todo con clases `dark:` ya incluidas en `styles.css` (`card`, `input`, `btn-*`, `field-error`, `muted`). El tema se aplica con `public/tema.js` antes de cargar Angular; la pantalla pública usa el tema guardado o el del sistema y ofrece "Cambiar tema" como login. Sin colores propios.

## 9. Seguridad de UI (resumen para el dev)

- Token solo en memoria; `history.replaceState` en el constructor; no loguear; no ponerlo en `routerLink`/`queryParams`.
- Mensaje de éxito de A idéntico siempre; no depender del código/cuerpo de respuesta para variar el texto, solo para 429/red/5xx.
- No `innerHTML` ni `bypassSecurityTrust*`; mensajes de backend se interpolan como texto.
- Al éxito de B, limpiar el token y los valores del formulario de memoria y llamar `auth.logout(false)`.
- No añadir recursos externos; no relajar la CSP.
- `autocomplete="off"` NO se usa: perjudica a los gestores de contraseñas.

## 10. Pruebas manuales sugeridas para el validador (QA)

1. Login: el enlace aparece tras "Ingresar" y navega a `/recuperar-password`.
2. A: envío vacío bloqueado; envío con usuario inexistente, existente y correo muestra el mismo mensaje; simular 429 y red caída.
3. B: abrir con token; confirmar que la barra queda sin token; recargar -> "Enlace no válido"; abrir sin token -> "Enlace no válido"; token falso/vencido -> "Enlace no válido"; contraseña débil -> mensajes; no coinciden; éxito -> aviso de sesiones cerradas y botón a login; ambas variantes de `tipo`.
4. Teclado completo y lector de pantalla (anuncio de errores y cambio de estado); tema claro/oscuro; 360/768/1280 px.
5. Red: confirmar que no hay peticiones a dominios distintos de la API.

## 11. Trazabilidad

Fuentes leídas: `intelecto-frontend/CLAUDE.md`, `src/app/app.routes.ts`, `features/auth/login.component.ts`, `features/auth/cambiar-password.component.ts`, `shared/password.ts`, `core/http/api-error.ts`, `core/auth/auth.interceptor.ts`, `core/auth/auth.guards.ts`, `src/styles.css`, `tailwind.config.js`, `public/_headers`, `intelecto-backend/src/common/utils/password.ts`, `modules/auth/dto/auth.dto.ts`. No verificado: comportamiento visual en navegador (no se ejecutó la app), `src/index.html` (`lang`), existencia de `ThemeService.alternar` más allá de su uso en login.
