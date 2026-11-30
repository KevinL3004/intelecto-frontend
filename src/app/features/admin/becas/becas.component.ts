import { Component, inject, OnInit, signal, ChangeDetectionStrategy } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminApi } from '../../../core/admin/admin.api';
import { AuthService } from '../../../core/auth/auth.service';
import { ToastService } from '../../../core/ui/toast.service';
import { mensajeError } from '../../../core/http/api-error';
import type { Beca } from '../../../core/ventas/ventas.api';

/** 0.01 a 100, hasta 2 decimales (igual que el backend). */
const PORCENTAJE = /^(?!0+(\.0+)?$)(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/;

/**
 * Becas: el Administrador define su nombre y porcentaje de descuento; quien vende solo elige
 * una de las activas al cobrar. Cambiar un porcentaje no altera las ventas ya registradas.
 */
@Component({
  selector: 'app-becas',
  imports: [FormsModule],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    <h1 class="page-title">Becas</h1>
    <p class="muted mb-4">
      Descuento sobre la compra (después del combo). En el punto de venta se elige una de las becas
      activas; nadie más puede escribir otro porcentaje.
    </p>

    @if (esAdmin) {
      <form class="card mb-4 grid gap-3 sm:grid-cols-4" (submit)="$event.preventDefault(); crear()">
        <div class="sm:col-span-2">
          <label class="label req" for="bn">Nombre</label>
          <input
            id="bn"
            aria-required="true"
            class="input"
            maxlength="60"
            placeholder="Ej.: Beca hermanos, Excelencia académica"
            [(ngModel)]="nombre"
            name="nombre"
          />
        </div>
        <div>
          <label class="label req" for="bp">Porcentaje de descuento</label>
          <div class="flex items-center gap-2">
            <input
              id="bp"
              aria-required="true"
              class="input w-28 text-right"
              inputmode="decimal"
              placeholder="50"
              [(ngModel)]="porcentaje"
              name="porcentaje"
            />
            <span>%</span>
          </div>
          @if (porcentaje && !valido(porcentaje)) {
            <p class="field-error">De 0.01 a 100</p>
          }
        </div>
        <div class="flex items-end justify-end">
          <button
            class="btn-primary"
            [disabled]="!nombre.trim() || !valido(porcentaje) || procesando()"
          >
            Agregar beca
          </button>
        </div>
      </form>
    }

    <div class="card overflow-x-auto p-0">
      <table class="table">
        <thead>
          <tr>
            <th>Beca</th>
            <th class="text-right">Descuento</th>
            <th>Estado</th>
            @if (esAdmin) {
              <th></th>
            }
          </tr>
        </thead>
        <tbody>
          @for (b of items(); track b.id) {
            <tr>
              @if (editId() === b.id) {
                <td>
                  <input class="input" maxlength="60" aria-label="Nombre" [(ngModel)]="eNombre" />
                </td>
                <td class="text-right">
                  <input
                    class="input w-24 text-right"
                    inputmode="decimal"
                    aria-label="Porcentaje"
                    [(ngModel)]="ePorcentaje"
                  />
                  %
                </td>
                <td>
                  <span [class]="b.activo ? 'badge-ok' : 'badge-off'">{{
                    b.activo ? 'Activa' : 'Inactiva'
                  }}</span>
                </td>
                <td class="text-right whitespace-nowrap">
                  <button class="btn-ghost btn-sm" (click)="editId.set(null)">Cancelar</button>
                  <button
                    class="btn-primary btn-sm"
                    [disabled]="!eNombre.trim() || !valido(ePorcentaje) || procesando()"
                    (click)="guardar(b)"
                  >
                    Guardar
                  </button>
                </td>
              } @else {
                <td>{{ b.nombre }}</td>
                <td class="money text-right">{{ pct(b.porcentaje) }} %</td>
                <td>
                  <span [class]="b.activo ? 'badge-ok' : 'badge-off'">{{
                    b.activo ? 'Activa' : 'Inactiva'
                  }}</span>
                </td>
                @if (esAdmin) {
                  <td class="text-right whitespace-nowrap">
                    <button class="btn-ghost btn-sm" (click)="editar(b)">Editar</button>
                    <button class="btn-ghost btn-sm" (click)="activar(b, !b.activo)">
                      {{ b.activo ? 'Desactivar' : 'Activar' }}
                    </button>
                  </td>
                }
              }
            </tr>
          } @empty {
            <tr>
              <td colspan="4" class="muted">
                Aún no hay becas. {{ esAdmin ? 'Agregue la primera arriba.' : '' }}
              </td>
            </tr>
          }
        </tbody>
      </table>
    </div>
  `,
})
export class BecasComponent implements OnInit {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  readonly esAdmin = inject(AuthService).tieneRol('ADMIN');
  readonly items = signal<Beca[]>([]);
  readonly procesando = signal(false);
  readonly editId = signal<number | null>(null);
  nombre = '';
  porcentaje = '';
  eNombre = '';
  ePorcentaje = '';

  ngOnInit() {
    this.cargar();
  }

  cargar() {
    this.api.becas(this.esAdmin).subscribe({
      next: (b) => this.items.set(b),
      error: (e) => this.toast.error(mensajeError(e)),
    });
  }

  valido(p: string) {
    return PORCENTAJE.test(String(p).trim()) && Number(p) > 0;
  }
  pct(p: string) {
    return Number(p).toString();
  }

  crear() {
    this.procesando.set(true);
    this.api
      .crearBeca({ nombre: this.nombre.trim(), porcentaje: this.porcentaje.trim() })
      .subscribe({
        next: () => {
          this.toast.ok('Beca agregada');
          this.nombre = '';
          this.porcentaje = '';
          this.procesando.set(false);
          this.cargar();
        },
        error: (e) => {
          this.procesando.set(false);
          this.toast.error(mensajeError(e));
        },
      });
  }

  editar(b: Beca) {
    this.eNombre = b.nombre;
    this.ePorcentaje = this.pct(b.porcentaje);
    this.editId.set(b.id);
  }

  guardar(b: Beca) {
    this.procesando.set(true);
    this.api
      .editarBeca(b.id, { nombre: this.eNombre.trim(), porcentaje: this.ePorcentaje.trim() })
      .subscribe({
        next: () => {
          this.toast.ok('Beca actualizada (aplica a ventas nuevas)');
          this.editId.set(null);
          this.procesando.set(false);
          this.cargar();
        },
        error: (e) => {
          this.procesando.set(false);
          this.toast.error(mensajeError(e));
        },
      });
  }

  activar(b: Beca, activo: boolean) {
    this.api.editarBeca(b.id, { activo }).subscribe({
      next: () => {
        this.toast.ok(
          activo ? 'Beca activada' : 'Beca desactivada: ya no aparece en el punto de venta',
        );
        this.cargar();
      },
      error: (e) => this.toast.error(mensajeError(e)),
    });
  }
}
