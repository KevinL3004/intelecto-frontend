import { ChangeDetectionStrategy, Component, input, model } from '@angular/core';
import { ETIQUETA_VER_PASSWORD, tituloVerPassword } from './ver-password';

/**
 * Ojo para mostrar/ocultar contraseñas. Va DESPUÉS del input en el DOM, dentro de un contenedor
 * `relative` que envuelve SOLO al input (no a los mensajes de error); se centra dentro del input, a la derecha. `controla` = id(s) del/los input(s).
 */
@Component({
  selector: 'app-boton-ver-password',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'absolute inset-y-0 right-1 flex items-center' },
  template: `
    <button
      type="button"
      class="btn-ghost h-8 w-8 p-0"
      aria-label="${ETIQUETA_VER_PASSWORD}"
      [attr.aria-pressed]="visible()"
      [attr.aria-controls]="controla()"
      [attr.title]="titulo()"
      (mousedown)="$event.preventDefault()"
      (click)="visible.set(!visible())"
    >
      <svg
        class="h-5 w-5"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="2"
        stroke-linecap="round"
        stroke-linejoin="round"
        aria-hidden="true"
        focusable="false"
      >
        @if (visible()) {
          <path
            d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"
          />
          <line x1="1" y1="1" x2="23" y2="23" />
        } @else {
          <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
          <circle cx="12" cy="12" r="3" />
        }
      </svg>
    </button>
  `,
})
export class BotonVerPasswordComponent {
  /** Id (o ids separados por espacio) de los inputs que controla, para `aria-controls`. */
  readonly controla = input.required<string>();
  readonly visible = model(false);
  titulo = () => tituloVerPassword(this.visible());
}
