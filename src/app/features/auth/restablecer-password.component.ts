import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  inject,
  Injector,
  signal,
} from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Title } from '@angular/platform-browser';
import { RouterLink } from '@angular/router';
import { AuthService } from '../../core/auth/auth.service';
import { RecuperacionApi } from '../../core/auth/recuperacion.api';
import { mensajeError } from '../../core/http/api-error';
import { BotonTemaComponent } from '../../shared/boton-tema.component';
import { BotonVerPasswordComponent } from '../../shared/boton-ver-password.component';
import { tipoCampoPassword } from '../../shared/ver-password';
import { AYUDA_PASSWORD, iguales, passwordSegura } from '../../shared/password';
import {
  cerrarSesionLocal,
  clasificarError,
  leerEnlace,
  limpiarUrl,
  MENSAJE_INESPERADO,
  MENSAJE_LIMITE,
  RUTA_RESTABLECER,
  TipoEnlace,
} from './recuperacion-flujo';

type Vista = 'formulario' | 'invalido' | 'exito';

const TEXTOS: Record<
  TipoEnlace,
  { titulo: string; ayuda: string; boton: string; exito: string; mensajeExito: string }
> = {
  recuperacion: {
    titulo: 'Restablecer contraseña',
    ayuda: 'Elija una nueva contraseña para su cuenta.',
    boton: 'Guardar contraseña',
    exito: 'Contraseña actualizada',
    mensajeExito:
      'Su contraseña se cambió correctamente. Por seguridad cerramos todas sus sesiones abiertas. ' +
      'Inicie sesión con su nueva contraseña.',
  },
  bienvenida: {
    titulo: 'Cree su contraseña',
    ayuda:
      'Le damos la bienvenida a INTELECTO. Cree la contraseña con la que ingresará al sistema.',
    boton: 'Crear contraseña',
    exito: 'Contraseña creada',
    mensajeExito:
      'Su contraseña quedó creada. Ya puede iniciar sesión con su usuario y esta contraseña.',
  },
};

@Component({
  selector: 'app-restablecer-password',
  imports: [ReactiveFormsModule, RouterLink, BotonTemaComponent, BotonVerPasswordComponent],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex min-h-screen items-center justify-center p-4">
      @switch (vista()) {
        @case ('invalido') {
          <div class="card w-full max-w-sm space-y-4 p-6">
            <div>
              <p class="text-sm font-semibold tracking-wide">INTELECTO</p>
              <h1 class="page-title" tabindex="-1">Enlace no válido</h1>
            </div>
            <p class="muted" role="alert">
              El enlace no es válido, ya venció o ya fue usado. Solicite uno nuevo.
            </p>
            <a class="btn-primary w-full" routerLink="/recuperar-password">
              Solicitar un enlace nuevo
            </a>
            <a class="btn-ghost btn-sm w-full" routerLink="/login">Volver a iniciar sesión</a>
          </div>
        }
        @case ('exito') {
          <div class="card w-full max-w-sm space-y-4 p-6">
            <div>
              <p class="text-sm font-semibold tracking-wide">INTELECTO</p>
              <h1 class="page-title" tabindex="-1">{{ textos.exito }}</h1>
            </div>
            <p class="muted" role="status">{{ textos.mensajeExito }}</p>
            <a class="btn-primary w-full" routerLink="/login">Ir a iniciar sesión</a>
          </div>
        }
        @default {
          <form
            class="card relative w-full max-w-sm space-y-4 p-6"
            [formGroup]="form"
            [attr.aria-busy]="cargando()"
            (ngSubmit)="guardar()"
          >
            <div class="pr-10">
              <p class="text-sm font-semibold tracking-wide">INTELECTO</p>
              <h1 class="page-title" tabindex="-1">{{ textos.titulo }}</h1>
              <p class="muted">{{ textos.ayuda }}</p>
              <p class="muted" id="pw-ayuda">{{ ayuda }}</p>
            </div>
            <div>
              <label class="label req" for="nueva">Nueva contraseña</label>
              <div class="relative">
                <input
                  id="nueva"
                  class="input pr-10"
                  [class.input-error]="errorNueva()"
                  [type]="tipo(ver())"
                  formControlName="nueva"
                  autocomplete="new-password"
                  autocapitalize="none"
                  spellcheck="false"
                  aria-required="true"
                  [attr.aria-invalid]="errorNueva() ? 'true' : null"
                  [attr.aria-describedby]="errorNueva() ? 'pw-ayuda nueva-error' : 'pw-ayuda'"
                  [readonly]="cargando()"
                />
                <app-boton-ver-password controla="nueva confirmar" [(visible)]="ver" />
              </div>
              @if (errorNueva()) {
                <p class="field-error" id="nueva-error">Falta: {{ errorNueva() }}</p>
              }
            </div>
            <div>
              <label class="label req" for="confirmar">Confirmar contraseña</label>
              <input
                id="confirmar"
                class="input"
                [class.input-error]="distintas()"
                [type]="tipo(ver())"
                formControlName="confirmar"
                autocomplete="new-password"
                autocapitalize="none"
                spellcheck="false"
                aria-required="true"
                [attr.aria-invalid]="distintas() ? 'true' : null"
                [attr.aria-describedby]="distintas() ? 'confirmar-error' : null"
                [readonly]="cargando()"
              />
              @if (distintas()) {
                <p class="field-error" id="confirmar-error">Las contraseñas no coinciden</p>
              }
            </div>
            <div aria-live="polite">
              @if (error()) {
                <p class="field-error">{{ error() }}</p>
              }
            </div>
            <button
              class="btn-primary w-full"
              type="submit"
              [disabled]="form.invalid || cargando()"
            >
              {{ cargando() ? 'Guardando…' : textos.boton }}
            </button>
            <app-boton-tema />
          </form>
        }
      }
    </div>
  `,
})
export class RestablecerPasswordComponent {
  private readonly api = inject(RecuperacionApi);
  private readonly auth = inject(AuthService);
  private readonly title = inject(Title);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly ayuda = AYUDA_PASSWORD;

  /** El token vive solo en memoria: nunca en storage, URL ni mensajes. */
  private token: string | null;
  readonly textos: (typeof TEXTOS)[TipoEnlace];

  readonly vista = signal<Vista>('formulario');
  readonly cargando = signal(false);
  readonly error = signal('');
  readonly ver = signal(false);
  readonly tipo = tipoCampoPassword;

  readonly form = inject(FormBuilder).nonNullable.group(
    {
      nueva: ['', [Validators.required, passwordSegura()]],
      confirmar: ['', Validators.required],
    },
    { validators: iguales },
  );

  constructor() {
    const enlace = leerEnlace(window.location);
    this.token = enlace.token;
    this.textos = TEXTOS[enlace.tipo];
    limpiarUrl(window.history, RUTA_RESTABLECER);
    if (this.token) {
      this.title.setTitle(`${this.textos.titulo} | INTELECTO`);
      this.enfocar('#nueva');
    } else {
      this.mostrarInvalido();
    }
  }

  errorNueva(): string {
    const c = this.form.controls.nueva;
    return c.dirty ? (c.errors?.['password'] ?? '') : '';
  }

  distintas(): boolean {
    return !!this.form.errors?.['distintas'] && this.form.controls.confirmar.dirty;
  }

  guardar() {
    if (this.form.invalid || this.cargando() || !this.token) return;
    this.cargando.set(true);
    this.ver.set(false);
    this.error.set('');
    this.api.restablecer(this.token, this.form.controls.nueva.value).subscribe({
      next: () => {
        this.token = null;
        this.form.reset();
        cerrarSesionLocal(this.auth);
        this.vista.set('exito');
        this.cargando.set(false);
        this.title.setTitle(`${this.textos.exito} | INTELECTO`);
        this.enfocar('h1');
      },
      error: (e) => {
        this.cargando.set(false);
        const tipo = clasificarError(e);
        if (tipo === 'tokenInvalido') {
          this.token = null;
          this.form.reset();
          this.mostrarInvalido();
        } else if (tipo === 'limite') {
          this.error.set(MENSAJE_LIMITE);
        } else if (tipo === 'red') {
          this.error.set(mensajeError(e));
        } else if (tipo === 'mensaje') {
          this.error.set(mensajeError(e));
          this.enfocar('#nueva');
        } else {
          this.error.set(MENSAJE_INESPERADO);
        }
      },
    });
  }

  private mostrarInvalido() {
    this.vista.set('invalido');
    this.title.setTitle('Enlace no válido | INTELECTO');
    this.enfocar('h1');
  }

  private enfocar(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
