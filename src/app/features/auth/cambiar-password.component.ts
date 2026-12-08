import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/ui/toast.service';
import { mensajeError } from '../../core/http/api-error';
import { BotonVerPasswordComponent } from '../../shared/boton-ver-password.component';
import { tipoCampoPassword } from '../../shared/ver-password';
import { AYUDA_PASSWORD, iguales, passwordSegura } from '../../shared/password';

@Component({
  selector: 'app-cambiar-password',
  imports: [ReactiveFormsModule, BotonVerPasswordComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex min-h-screen items-center justify-center p-4">
      <form class="card w-full max-w-sm space-y-4 p-6" [formGroup]="form" (ngSubmit)="guardar()">
        <div>
          <h1 class="page-title">Cambiar contraseña</h1>
          <p class="muted">{{ ayuda }}</p>
        </div>
        <div>
          <label class="label req" for="a">Contraseña actual</label>
          <div class="relative">
            <input
              id="a"
              aria-required="true"
              class="input pr-10"
              [type]="tipo(verActual())"
              formControlName="actual"
              autocomplete="current-password"
              autocapitalize="none"
              spellcheck="false"
            />
            <app-boton-ver-password controla="a" [(visible)]="verActual" />
          </div>
        </div>
        <div>
          <label class="label req" for="n">Nueva contraseña</label>
          <div class="relative">
            <input
              id="n"
              aria-required="true"
              class="input pr-10"
              [type]="tipo(ver())"
              formControlName="nueva"
              autocomplete="new-password"
              autocapitalize="none"
              spellcheck="false"
            />
            <app-boton-ver-password controla="n c" [(visible)]="ver" />
          </div>
          @if (form.controls.nueva.errors?.['password'] && form.controls.nueva.dirty) {
            <p class="field-error">Falta: {{ form.controls.nueva.errors?.['password'] }}</p>
          }
        </div>
        <div>
          <label class="label req" for="c">Confirmar</label>
          <input
            id="c"
            aria-required="true"
            class="input"
            [type]="tipo(ver())"
            formControlName="confirmar"
            autocomplete="new-password"
            autocapitalize="none"
            spellcheck="false"
          />
          @if (form.errors?.['distintas'] && form.get('confirmar')?.dirty) {
            <p class="field-error">Las contraseñas no coinciden</p>
          }
        </div>
        @if (error()) {
          <p class="field-error">{{ error() }}</p>
        }
        <div class="flex gap-2">
          <button type="button" class="btn-secondary flex-1" (click)="auth.logout()">Salir</button>
          <button class="btn-primary flex-1" type="submit" [disabled]="form.invalid || cargando()">
            Guardar
          </button>
        </div>
      </form>
    </div>
  `,
})
export class CambiarPasswordComponent {
  readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  readonly cargando = signal(false);
  readonly ver = signal(false);
  readonly verActual = signal(false);
  readonly tipo = tipoCampoPassword;
  readonly error = signal('');
  readonly ayuda = AYUDA_PASSWORD;

  readonly form = inject(FormBuilder).nonNullable.group(
    {
      actual: ['', Validators.required],
      nueva: ['', [Validators.required, passwordSegura(() => this.auth.usuario()?.username)]],
      confirmar: ['', Validators.required],
    },
    { validators: iguales },
  );

  guardar() {
    if (this.form.invalid) return;
    this.cargando.set(true);
    this.ver.set(false);
    this.verActual.set(false);
    const { actual, nueva } = this.form.getRawValue();
    this.auth.cambiarPassword(actual, nueva).subscribe({
      next: () => {
        this.toast.ok('Contraseña actualizada');
        this.router.navigate(['/inicio']);
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }
}
