import { Component, ChangeDetectionStrategy, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { InactividadService } from './core/auth/inactividad.service';
import { ToastsComponent } from './core/ui/toasts.component';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, ToastsComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `<router-outlet /><app-toasts />`,
})
export class AppComponent {
  /** Se instancia aquí para que vigile la inactividad mientras haya sesión. */
  private readonly inactividad = inject(InactividadService);
}
