import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { etiquetaCambioTema } from '../core/theme/tema-logica';
import { ThemeService } from '../core/theme/theme.service';

/** Botón solo icono para las tarjetas de auth. Va como último hijo de una tarjeta `relative`. */
@Component({
  selector: 'app-boton-tema',
  changeDetection: ChangeDetectionStrategy.Eager,
  host: { class: 'absolute right-2 top-2' },
  template: `
    <button
      type="button"
      class="btn-ghost h-10 w-10 p-0"
      [attr.aria-label]="etiqueta()"
      [attr.title]="etiqueta()"
      (click)="theme.alternarClaroOscuro()"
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
        @if (theme.oscuro()) {
          <circle cx="12" cy="12" r="4" />
          <path
            d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41"
          />
        } @else {
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        }
      </svg>
    </button>
  `,
})
export class BotonTemaComponent {
  readonly theme = inject(ThemeService);
  etiqueta = () => etiquetaCambioTema(this.theme.oscuro());
}
