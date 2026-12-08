import { Component, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { ThemeService } from '../../core/theme/theme.service';
import { InactividadService } from '../../core/auth/inactividad.service';
import { BotonTemaComponent } from '../../shared/boton-tema.component';
import { BotonVerPasswordComponent } from '../../shared/boton-ver-password.component';
import { tipoCampoPassword } from '../../shared/ver-password';
import { mensajeError } from '../../core/http/api-error';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, BotonTemaComponent, BotonVerPasswordComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex min-h-screen items-center justify-center p-4">
      <form
        class="card relative w-full max-w-sm space-y-4 p-6"
        [formGroup]="form"
        (ngSubmit)="entrar()"
      >
        <div class="pr-10">
          <p class="text-sm font-semibold tracking-wide">INTELECTO</p>
          <h1 class="page-title">Iniciar sesión</h1>
        </div>
        <div>
          <label class="label req" for="u">Usuario</label>
          <input
            id="u"
            aria-required="true"
            class="input"
            formControlName="username"
            autocomplete="username"
            autofocus
          />
        </div>
        <div>
          <label class="label req" for="p">Contraseña</label>
          <div class="relative">
            <input
              id="p"
              aria-required="true"
              class="input pr-10"
              [type]="tipo(ver())"
              formControlName="password"
              autocomplete="current-password"
              autocapitalize="none"
              spellcheck="false"
            />
            <app-boton-ver-password controla="p" [(visible)]="ver" />
          </div>
        </div>
        @if (inactividad.aviso(); as aviso) {
          <p class="text-sm text-amber-700 dark:text-amber-400" role="alert">{{ aviso }}</p>
        }
        @if (error()) {
          <p class="field-error">{{ error() }}</p>
        }
        <button class="btn-primary w-full" type="submit" [disabled]="form.invalid || cargando()">
          {{ cargando() ? 'Ingresando…' : 'Ingresar' }}
        </button>
        <a class="btn-ghost btn-sm w-full" routerLink="/recuperar-password"
          >¿Olvidó su contraseña?</a
        >
        <app-boton-tema />
      </form>
    </div>
  `,
})
export class LoginComponent {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);
  readonly theme = inject(ThemeService);
  readonly inactividad = inject(InactividadService);
  readonly cargando = signal(false);
  readonly ver = signal(false);
  readonly tipo = tipoCampoPassword;
  readonly error = signal('');

  readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  entrar() {
    if (this.form.invalid) return;
    this.cargando.set(true);
    this.ver.set(false);
    this.error.set('');
    const { username, password } = this.form.getRawValue();
    this.auth.login(username.trim(), password).subscribe({
      next: (r) => {
        if (r.usuario.tema) this.theme.set(r.usuario.tema, false);
        // CU-01: el cajero entra directo al punto de venta (allí abre turno si no tiene).
        const destino = r.usuario.rol === 'CAJERO' ? '/pos' : '/inicio';
        this.router.navigate([r.usuario.debeCambiarPassword ? '/cambiar-password' : destino]);
      },
      error: (e) => {
        this.error.set(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }
}
