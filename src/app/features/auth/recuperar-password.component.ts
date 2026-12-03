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
import { RecuperacionApi } from '../../core/auth/recuperacion.api';
import { mensajeError } from '../../core/http/api-error';
import { ThemeService } from '../../core/theme/theme.service';
import { MENSAJE_INESPERADO, MENSAJE_LIMITE, resultadoSolicitud } from './recuperacion-flujo';

@Component({
  selector: 'app-recuperar-password',
  imports: [ReactiveFormsModule, RouterLink],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <div class="flex min-h-screen items-center justify-center p-4">
      @if (enviado()) {
        <div class="card w-full max-w-sm space-y-4 p-6">
          <div>
            <p class="text-sm font-semibold tracking-wide">INTELECTO</p>
            <h1 class="page-title" tabindex="-1">Revise su correo</h1>
          </div>
          <p class="muted" role="status">{{ enviado() }}</p>
          <a class="btn-primary w-full" routerLink="/login">Volver a iniciar sesión</a>
          <button type="button" class="btn-ghost btn-sm w-full" (click)="otro()">
            Usar otro usuario o correo
          </button>
        </div>
      } @else {
        <form
          class="card w-full max-w-sm space-y-4 p-6"
          [formGroup]="form"
          [attr.aria-busy]="cargando()"
          (ngSubmit)="enviar()"
        >
          <div>
            <p class="text-sm font-semibold tracking-wide">INTELECTO</p>
            <h1 class="page-title" tabindex="-1">Recuperar contraseña</h1>
            <p class="muted">
              Escriba su usuario o su correo electrónico y le enviaremos un enlace para crear una
              nueva contraseña.
            </p>
          </div>
          <div>
            <label class="label req" for="ident">Usuario o correo electrónico</label>
            <input
              id="ident"
              class="input"
              [class.input-error]="vacioVisible()"
              type="text"
              formControlName="identificador"
              autocomplete="username"
              autocapitalize="none"
              spellcheck="false"
              maxlength="254"
              aria-required="true"
              [attr.aria-invalid]="vacioVisible() ? 'true' : null"
              [attr.aria-describedby]="vacioVisible() ? 'ident-error' : null"
              [readonly]="cargando()"
            />
            @if (vacioVisible()) {
              <p class="field-error" id="ident-error">Escriba su usuario o correo electrónico.</p>
            }
          </div>
          <div aria-live="polite">
            @if (error()) {
              <p class="field-error">{{ error() }}</p>
            }
          </div>
          <button class="btn-primary w-full" type="submit" [disabled]="form.invalid || cargando()">
            {{ cargando() ? 'Enviando…' : 'Enviar enlace' }}
          </button>
          <a class="btn-ghost btn-sm w-full" routerLink="/login">Volver a iniciar sesión</a>
          <button type="button" class="btn-ghost btn-sm w-full" (click)="theme.alternar()">
            Cambiar tema
          </button>
        </form>
      }
    </div>
  `,
})
export class RecuperarPasswordComponent {
  private readonly api = inject(RecuperacionApi);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  readonly theme = inject(ThemeService);
  readonly cargando = signal(false);
  readonly error = signal('');
  /** Mensaje genérico de éxito; vacío mientras se muestra el formulario. */
  readonly enviado = signal('');

  readonly form = inject(FormBuilder).nonNullable.group({
    identificador: ['', Validators.required],
  });

  constructor() {
    inject(Title).setTitle('Recuperar contraseña | INTELECTO');
    this.enfocar('#ident');
  }

  vacioVisible() {
    const c = this.form.controls.identificador;
    return c.touched && c.invalid;
  }

  enviar() {
    this.form.markAllAsTouched();
    const identificador = this.form.controls.identificador.value.trim();
    if (!identificador || this.cargando()) return;
    this.cargando.set(true);
    this.error.set('');
    this.api.solicitar(identificador).subscribe({
      next: () => this.terminar(resultadoSolicitud()),
      error: (e) => this.terminar(resultadoSolicitud(e), e),
    });
  }

  otro() {
    this.form.reset();
    this.enviado.set('');
    this.enfocar('#ident');
  }

  private terminar(r: ReturnType<typeof resultadoSolicitud>, e?: unknown) {
    this.cargando.set(false);
    if (r.estado === 'enviado') {
      this.form.reset();
      this.enviado.set(r.mensaje);
      this.enfocar('h1');
      return;
    }
    this.error.set(
      r.tipo === 'limite'
        ? MENSAJE_LIMITE
        : r.tipo === 'red' || r.tipo === 'mensaje'
          ? mensajeError(e)
          : MENSAJE_INESPERADO,
    );
  }

  private enfocar(selector: string) {
    afterNextRender(() => this.host.nativeElement.querySelector<HTMLElement>(selector)?.focus(), {
      injector: this.injector,
    });
  }
}
