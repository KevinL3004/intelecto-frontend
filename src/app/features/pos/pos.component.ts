import {
  Component,
  computed,
  HostListener,
  inject,
  OnDestroy,
  OnInit,
  signal,
  ChangeDetectionStrategy,
} from '@angular/core';
import { DatePipe } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Subject, Subscription, debounceTime, switchMap, catchError, of } from 'rxjs';
import { AuthService } from '../../core/auth/auth.service';
import { ToastService } from '../../core/ui/toast.service';
import { mensajeError } from '../../core/http/api-error';
import { CatalogoApi, Combo, FilaPrecio, Grado } from '../../core/catalogo/catalogo.api';
import { AdminApi, Persona } from '../../core/admin/admin.api';
import {
  Alumno,
  Beca,
  CajaDisponible,
  Conteo,
  Cotizacion,
  Denominacion,
  Empresa,
  ESTADO_LINEA,
  FilaVenta,
  Metodo,
  PagoEntrada,
  Venta,
  VentaInput,
  VentasApi,
} from '../../core/ventas/ventas.api';
import { ConteoComponent } from '../../shared/conteo.component';
import { ComprobanteComponent } from '../ventas/comprobante.component';
import { EnvioCorreoComponent } from '../ventas/envio-correo.component';

interface Linea {
  libroId: number;
  titulo: string;
  cantidad: number;
  /** Se lo lleva ahora (true) o queda reservado para recoger después (false). */
  ahora: boolean;
}
interface Bloque {
  /** Identificador local (para el @for); no va al backend. */
  clave: number;
  alumnoId: number | null;
  nombres: string;
  apellidos: string;
  gradoId: number | null;
  comboId: number | null;
  licencia: string;
  lineas: Linea[];
}
/** Igual que el backend: solo dígitos (con ceros a la izquierda), hasta 12, no todo ceros. */
const LICENCIA = /^(?=\d*[1-9])\d{1,12}$/;
const K_AUTO_IMPRIMIR = 'svi.pos.autoImprimir';
/** Minúsculas y sin tildes, para buscar "matematica" y encontrar "Matemática". */
const norm = (t: string) =>
  t
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
/** La cotización anterior sigue vigente (no reemplazar el total mostrado). */
const SIN_CAMBIO = Symbol('sin-cambio');
const leerAutoImprimir = () => {
  try {
    return localStorage.getItem(K_AUTO_IMPRIMIR) !== '0';
  } catch {
    return true;
  }
};
interface PagoForm {
  metodoPagoId: number;
  montoBase: string;
  recibido: string;
  referencia: string;
  medio: '' | 'TERMINAL' | 'LINK_PAGO' | 'OTRO';
}

/**
 * Punto de venta: apertura de turno (CU-02), venta (CU-04) y cobro (CU-05).
 * El frontend nunca calcula montos finales: todo sale de POST /ventas/cotizar.
 */
@Component({
  selector: 'app-pos',
  imports: [
    FormsModule,
    DatePipe,
    RouterLink,
    ConteoComponent,
    ComprobanteComponent,
    EnvioCorreoComponent,
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  template: `
    @if (cargando()) {
      <p class="muted">Cargando…</p>
    } @else if (!turno()) {
      <!-- ================= APERTURA ================= -->
      <h1 class="page-title">Abrir turno de caja</h1>
      <p class="muted mb-4">Elija la caja y cuente el fondo (sencillo) con el que inicia.</p>
      @if (!cajas().length) {
        <div class="card muted">No hay cajas disponibles. Todas están ocupadas o inactivas.</div>
      } @else {
        <div class="card space-y-4">
          <div class="flex flex-wrap gap-2">
            @for (c of cajas(); track c.id) {
              <button
                class="btn"
                [class]="cajaId() === c.id ? 'btn-primary' : 'btn-secondary'"
                (click)="cajaId.set(c.id)"
              >
                Caja {{ c.numero }} · {{ c.colegio }}
              </button>
            }
          </div>
          @if (cajaSel(); as caja) {
            <p class="text-sm">
              Fondo asignado a la caja: <strong class="money">Q{{ caja.fondoAsignado }}</strong>
            </p>
            <app-conteo [denominaciones]="denominaciones()" (cambio)="conteoApertura = $event" />
            @if (conteoApertura.total !== fondoNormal(caja.fondoAsignado)) {
              <div>
                <label class="label req" for="obsA">
                  El fondo contado no coincide con el asignado: escriba una observación
                </label>
                <input
                  id="obsA"
                  aria-required="true"
                  class="input"
                  maxlength="250"
                  [(ngModel)]="obsApertura"
                />
              </div>
            }
            <div class="flex justify-end">
              <button
                class="btn-primary"
                [disabled]="
                  procesando() ||
                  (conteoApertura.total !== fondoNormal(caja.fondoAsignado) && !obsApertura.trim())
                "
                (click)="abrir()"
              >
                Abrir turno
              </button>
            </div>
          }
        </div>
      }
    } @else if (comprobante()) {
      <!-- ================= COMPROBANTE ================= -->
      <div class="grid items-start gap-4 lg:grid-cols-2">
        <app-comprobante [venta]="comprobante()!" [empresa]="empresa()" />
        <div class="space-y-4 print:hidden">
          <div class="card space-y-3">
            <p class="font-medium">Venta {{ comprobante()!.codigo }} registrada</p>
            <div class="flex flex-wrap gap-2">
              <button class="btn-primary" (click)="imprimir()">Imprimir comprobante</button>
              <button class="btn-secondary" (click)="nuevaVenta()">Nueva venta (F2)</button>
            </div>
            <label class="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                [ngModel]="autoImprimir()"
                (ngModelChange)="cambiarAutoImprimir($event)"
              />
              Abrir la impresión automáticamente al cobrar
            </label>
          </div>
          <div class="card">
            <app-envio-correo [venta]="comprobante()!" (actualizada)="comprobante.set($event)" />
          </div>
        </div>
      </div>
    } @else {
      <!-- ================= VENTA ================= -->
      <div class="mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 class="page-title">Punto de venta</h1>
          <p class="muted">
            Caja {{ turno()!.cajaNumero }} · {{ turno()!.colegio }} · turno abierto desde
            {{ turno()!.abiertoEn | date: 'HH:mm' }}
          </p>
        </div>
        <div class="flex flex-wrap gap-2">
          <button class="btn-secondary btn-sm" (click)="nuevaVenta()">Limpiar (F2)</button>
          <a class="btn-secondary btn-sm" routerLink="/pos/cierre">Cerrar turno</a>
        </div>
      </div>

      <div class="grid gap-4 lg:grid-cols-5">
        <!-- Columna izquierda: cliente y libros -->
        <div class="space-y-4 lg:col-span-3">
          <div class="card grid gap-3 sm:grid-cols-2">
            <div class="relative sm:col-span-2">
              <label class="label" for="cli">Cliente (NIT o nombre)</label>
              @if (cliente(); as c) {
                <div
                  class="flex items-center justify-between rounded-lg border border-zinc-300 px-3 py-2 text-sm dark:border-zinc-700"
                >
                  <span
                    >{{ c.nombres }} {{ c.apellidos }} ·
                    <span class="font-mono">{{ c.nit }}</span></span
                  >
                  <button class="btn-ghost btn-sm" (click)="cliente.set(null)">Cambiar</button>
                </div>
              } @else {
                <input
                  id="cli"
                  class="input"
                  placeholder="Buscar cliente… (vacío = Consumidor Final)"
                  autocomplete="off"
                  [ngModel]="busquedaCliente()"
                  (ngModelChange)="buscarCliente($event)"
                />
                @if (!nuevoCliente() && (resultadosCliente().length || busquedaCliente())) {
                  <div
                    class="absolute z-10 mt-1 w-full rounded-lg border border-zinc-200 bg-white shadow-sm dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    @for (p of resultadosCliente(); track p.id) {
                      <button
                        class="block w-full px-3 py-2 text-left text-sm hover:bg-zinc-100 dark:hover:bg-zinc-800"
                        (click)="elegirCliente(p)"
                      >
                        {{ p.nombres }} {{ p.apellidos }} ·
                        <span class="font-mono">{{ p.nit }}</span>
                      </button>
                    }
                    <button
                      class="block w-full px-3 py-2 text-left text-sm text-accent-600 hover:bg-zinc-100 dark:text-accent-400 dark:hover:bg-zinc-800"
                      (click)="abrirNuevoCliente()"
                    >
                      + Registrar cliente nuevo
                    </button>
                  </div>
                }
              }
            </div>
            @if (nuevoCliente()) {
              <div
                class="grid gap-2 rounded-lg border border-dashed border-zinc-300 p-3 sm:col-span-2 sm:grid-cols-3 dark:border-zinc-700"
              >
                <input
                  class="input"
                  id="ncNombres"
                  placeholder="Nombres *"
                  aria-required="true"
                  [(ngModel)]="nc.nombres"
                />
                <input class="input" placeholder="Apellidos" [(ngModel)]="nc.apellidos" />
                <input class="input uppercase" placeholder="NIT o CF" [(ngModel)]="nc.nit" />
                <input
                  class="input"
                  placeholder="Celular *"
                  aria-label="Celular"
                  aria-required="true"
                  inputmode="tel"
                  [(ngModel)]="nc.telefono"
                />
                <input
                  class="input sm:col-span-2"
                  type="email"
                  placeholder="Correo (para enviarle el comprobante)"
                  [(ngModel)]="nc.correo"
                />
                <input
                  class="input sm:col-span-3"
                  maxlength="250"
                  placeholder="Dirección (opcional: para envíos a domicilio)"
                  [(ngModel)]="nc.direccion"
                />
                <div class="flex justify-end gap-2 sm:col-span-3">
                  <button class="btn-secondary btn-sm" (click)="nuevoCliente.set(false)">
                    Cancelar
                  </button>
                  <button
                    class="btn-primary btn-sm"
                    [disabled]="!nc.nombres.trim() || !celularValido(nc.telefono)"
                    (click)="registrarCliente()"
                  >
                    Guardar
                  </button>
                </div>
              </div>
            }
            @if (cliente(); as c) {
              @if (sinCelular()) {
                <div
                  class="flex flex-wrap items-end gap-2 rounded-lg border border-amber-400 p-2 text-sm sm:col-span-2 dark:border-amber-700"
                  role="status"
                >
                  <div class="grow">
                    <label class="label req" for="celcli">Celular del cliente</label>
                    <input
                      id="celcli"
                      aria-required="true"
                      class="input"
                      [class.input-error]="intento()"
                      inputmode="tel"
                      placeholder="5555-1234"
                      [(ngModel)]="celular"
                    />
                  </div>
                  <button
                    class="btn-primary btn-sm"
                    [disabled]="!celularValido(celular) || procesando()"
                    (click)="guardarCelular()"
                  >
                    Guardar celular
                  </button>
                </div>
              }
              <p class="muted text-xs sm:col-span-2">
                @if (c.correo) {
                  El comprobante se enviará a <span class="font-mono">{{ c.correo }}</span>
                } @else {
                  Sin correo registrado: podrá escribir uno al terminar la venta.
                }
              </p>
              @if (porRecoger().length) {
                <div
                  class="rounded-lg border border-amber-400 p-2 text-sm sm:col-span-2 dark:border-amber-700"
                  role="status"
                >
                  <p class="font-medium text-amber-700 dark:text-amber-400">
                    Tiene libros por recoger de compras anteriores
                  </p>
                  @for (v of porRecoger(); track v.id) {
                    <p class="flex flex-wrap items-center justify-between gap-2">
                      <span
                        ><span class="font-mono">{{ v.codigo }}</span> ·
                        {{ v.fecha | date: 'dd/MM/yyyy'
                        }}{{ v.alumno ? ' · ' + v.alumno : '' }}</span
                      >
                      <a class="btn-ghost btn-sm" [routerLink]="['/ventas', v.id]"
                        >Ver y entregar</a
                      >
                    </p>
                  }
                </div>
              }
              @if (hijos().length) {
                <div class="flex flex-wrap items-center gap-2 sm:col-span-2">
                  <span class="muted text-xs">Alumnos registrados:</span>
                  @for (h of hijos(); track h.id) {
                    <button
                      class="btn-secondary btn-sm"
                      [disabled]="enVenta(h.id)"
                      (click)="agregarHijo(h)"
                    >
                      + {{ h.nombre }}{{ h.grado ? ' · ' + h.grado : '' }}
                    </button>
                  }
                </div>
              }
            }
          </div>

          @for (b of bloques(); track b.clave; let i = $index) {
            <div class="card space-y-3 p-0">
              <div class="grid gap-3 p-4 pb-0 sm:grid-cols-6">
                <div class="flex items-center justify-between sm:col-span-6">
                  <p class="font-medium">
                    Alumno {{ i + 1 }}
                    @if (b.alumnoId) {
                      <span class="badge-ok ml-1">registrado</span>
                    }
                  </p>
                  @if (bloques().length > 1) {
                    <button class="btn-ghost btn-sm" (click)="quitarAlumno(i)">
                      Quitar alumno
                    </button>
                  }
                </div>
                <div class="sm:col-span-2">
                  <label class="label" [class.req]="requiereNombre()" [for]="'an' + b.clave"
                    >Nombres</label
                  >
                  <input
                    [id]="'an' + b.clave"
                    class="input"
                    [class.input-error]="intento() && falta(b, 'nombre')"
                    [attr.aria-required]="requiereNombre() || null"
                    maxlength="100"
                    [readonly]="!!b.alumnoId"
                    [ngModel]="b.nombres"
                    (ngModelChange)="editarBloque(i, { nombres: $event })"
                  />
                </div>
                <div class="sm:col-span-2">
                  <label class="label" [for]="'aa' + b.clave">Apellidos</label>
                  <input
                    [id]="'aa' + b.clave"
                    class="input"
                    maxlength="100"
                    [readonly]="!!b.alumnoId"
                    [ngModel]="b.apellidos"
                    (ngModelChange)="editarBloque(i, { apellidos: $event })"
                  />
                </div>
                <div class="sm:col-span-2">
                  <label class="label" [for]="'ag' + b.clave">Grado</label>
                  <select
                    [id]="'ag' + b.clave"
                    class="input"
                    [ngModel]="b.gradoId"
                    (ngModelChange)="elegirGrado(i, $event)"
                  >
                    <option [ngValue]="null">— Sin grado —</option>
                    @for (g of grados(); track g.id) {
                      <option [ngValue]="g.id">
                        {{ g.nombre }}{{ comboDe(g.id) ? ' · combo' : '' }}
                      </option>
                    }
                  </select>
                </div>
                <div class="sm:col-span-3">
                  <label class="label" [for]="'al' + b.clave">Licencia digital</label>
                  <input
                    [id]="'al' + b.clave"
                    class="input font-mono"
                    [class.input-error]="!!b.licencia && !licenciaValida(b.licencia)"
                    maxlength="12"
                    inputmode="numeric"
                    autocomplete="off"
                    placeholder="No. de licencia (solo números)"
                    [ngModel]="b.licencia"
                    (ngModelChange)="editarBloque(i, { licencia: $event }, true)"
                  />
                  @if (b.licencia && !licenciaValida(b.licencia)) {
                    <p class="field-error">Solo números (hasta 12 dígitos)</p>
                  }
                </div>
                <div class="flex items-end justify-end text-sm sm:col-span-3">
                  @if (resumenGrupo(i); as r) {
                    <span>
                      @if (r.comboAplicado) {
                        <span class="text-emerald-600 dark:text-emerald-400"
                          >Combo −Q{{ r.descuentoCombo }} ·
                        </span>
                      }
                      @if (r.descuentoBeca !== '0.00') {
                        <span class="text-emerald-600 dark:text-emerald-400"
                          >Beca −Q{{ r.descuentoBeca }} ·
                        </span>
                      }
                      Subtotal alumno:
                      <strong class="money">Q{{ restar(r.subtotal, r.descuento) }}</strong>
                    </span>
                  }
                </div>
              </div>
              <div class="overflow-x-auto">
                <table class="table">
                  <thead>
                    <tr>
                      <th>Libro</th>
                      <th class="w-20 text-right">Cant.</th>
                      <th class="w-24 text-right">Precio</th>
                      <th class="w-24 text-right">Subtotal</th>
                      <th>Entrega</th>
                      <th class="w-8"></th>
                    </tr>
                  </thead>
                  <tbody>
                    @for (l of b.lineas; track l.libroId; let j = $index) {
                      <tr>
                        <td>{{ l.titulo }}</td>
                        <td class="text-right">
                          <input
                            class="input w-16 text-right"
                            type="number"
                            min="1"
                            max="99"
                            [attr.aria-label]="'Cantidad de ' + l.titulo"
                            [ngModel]="l.cantidad"
                            (ngModelChange)="cambiarCantidad(i, j, $event)"
                          />
                        </td>
                        <td class="money text-right">{{ precioDe(i, l.libroId) }}</td>
                        <td class="money text-right">{{ subtotalDe(i, l.libroId) }}</td>
                        <td class="text-xs">
                          @for (p of planDe(i, l.libroId); track $index) {
                            <span
                              class="mb-0.5 mr-1 inline-block sm:whitespace-nowrap"
                              [class]="badge(p.estado)"
                            >
                              {{ p.cantidad }} · {{ textoEstado(p.estado)
                              }}{{ p.colegioOrigen ? ' (' + p.colegioOrigen + ')' : '' }}
                            </span>
                          }
                          @if (errorDe(i, l.libroId); as e) {
                            <span class="text-rose-600 dark:text-rose-400">{{ e }}</span>
                          }
                          @if (conExistencia(i, l.libroId)) {
                            <label class="mt-0.5 inline-flex items-center gap-1 whitespace-nowrap">
                              <input
                                type="checkbox"
                                [attr.aria-label]="'Se lleva ahora: ' + l.titulo"
                                [ngModel]="l.ahora"
                                (ngModelChange)="entregaLibro(i, j, $event)"
                              />
                              Se lleva ahora
                            </label>
                          }
                        </td>
                        <td>
                          <button
                            class="btn-ghost btn-sm"
                            [attr.aria-label]="'Quitar ' + l.titulo"
                            (click)="quitar(i, j)"
                          >
                            ✕
                          </button>
                        </td>
                      </tr>
                    } @empty {
                      <tr>
                        <td colspan="6" class="py-6 text-center muted">
                          Elija el grado para cargar su combo o agregue libros
                        </td>
                      </tr>
                    }
                  </tbody>
                </table>
              </div>
              <!-- Buscador de libros (fuera de la tabla para que la lista no quede recortada) -->
              <div class="relative px-4 pb-4">
                <input
                  class="input"
                  [id]="'lib' + b.clave"
                  [class.input-error]="intento() && !b.lineas.length"
                  role="combobox"
                  aria-label="Agregar libro"
                  aria-autocomplete="list"
                  autocomplete="off"
                  [attr.aria-expanded]="libAbierto() === b.clave"
                  [attr.aria-controls]="'libs' + b.clave"
                  [attr.aria-activedescendant]="
                    libAbierto() === b.clave && librosFiltrados(i).length
                      ? 'libs' + b.clave + '-' + libActivo()
                      : null
                  "
                  placeholder="+ Agregar libro: escriba título, ISBN o editorial…"
                  [ngModel]="libAbierto() === b.clave ? libTexto() : ''"
                  (ngModelChange)="buscarLibro(b.clave, $event)"
                  (focus)="abrirLibros(b.clave)"
                  (click)="abrirLibros(b.clave)"
                  (keydown)="teclaLibro($event, i)"
                  (blur)="cerrarLibros()"
                />
                @if (libAbierto() === b.clave) {
                  <ul
                    [id]="'libs' + b.clave"
                    role="listbox"
                    aria-label="Libros disponibles"
                    class="absolute left-4 right-4 z-20 mt-1 max-h-72 overflow-auto rounded-lg border border-zinc-200 bg-white py-1 shadow-lg dark:border-zinc-800 dark:bg-zinc-950"
                  >
                    @for (f of librosFiltrados(i); track f.libroId; let k = $index) {
                      <li
                        [id]="'libs' + b.clave + '-' + k"
                        role="option"
                        [attr.aria-selected]="k === libActivo()"
                        class="flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-sm"
                        [class.bg-zinc-100]="k === libActivo()"
                        [class.dark:bg-zinc-800]="k === libActivo()"
                        (mousedown)="$event.preventDefault(); elegirLibro(i, f.libroId)"
                        (mouseenter)="libActivo.set(k)"
                      >
                        <span class="min-w-0">
                          <span class="block truncate">{{ f.titulo }}</span>
                          <span class="muted block truncate text-xs"
                            >{{ f.editorial || 'Sin editorial'
                            }}{{ f.isbn ? ' · ' + f.isbn : '' }}</span
                          >
                        </span>
                        <span class="shrink-0 text-right">
                          <span class="money block">Q{{ f.precio }}</span>
                          <span
                            class="block text-xs"
                            [class.text-amber-600]="!hayDisponible(f.libroId)"
                            [class.muted]="hayDisponible(f.libroId)"
                            >{{ textoDisponible(f.libroId) }}</span
                          >
                        </span>
                      </li>
                    } @empty {
                      <li class="muted px-3 py-2 text-sm">
                        Ningún libro coincide con «{{ libTexto() }}»
                      </li>
                    }
                  </ul>
                }
              </div>
            </div>
          }
          <button class="btn-secondary w-full" (click)="agregarAlumno()">
            + Agregar otro alumno (hermano)
          </button>
          <label class="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              [ngModel]="entregarAhora()"
              (ngModelChange)="entregarTodo($event)"
            />
            Se lleva ahora todos los libros en existencia (o elija libro por libro en "Se lleva
            ahora"; los demás quedan reservados para recoger)
          </label>
        </div>

        <!-- Columna derecha: recargos, totales y cobro -->
        <div class="space-y-4 lg:col-span-2">
          <div
            class="card border-amber-300 bg-amber-50/60 p-3 text-sm dark:border-amber-900 dark:bg-amber-950/20"
            role="note"
            aria-label="Recargos vigentes por método de pago"
          >
            <p class="mb-1 font-medium">Recargos vigentes</p>
            @for (m of metodosVigentes(); track m.id) {
              <div class="flex items-baseline justify-between gap-2">
                <span>
                  {{ m.nombre }}
                  <span
                    [class]="
                      m.recargoPct !== '0.00'
                        ? 'font-semibold text-amber-700 dark:text-amber-400'
                        : 'muted'
                    "
                    >{{ m.recargoPct !== '0.00' ? '+' + m.recargoPct + ' %' : 'sin recargo' }}</span
                  >
                </span>
                @if (totalCon(m.id); as t) {
                  <span class="money" [title]="'Si paga todo con ' + m.nombre.toLowerCase()"
                    >Q{{ t }}</span
                  >
                }
              </div>
            }
            @if (hayRecargo() && cot()) {
              <p class="muted mt-1 text-xs">
                Total si paga todo con cada método. Informe el recargo al cliente antes de cobrar.
              </p>
            }
          </div>
          <div class="card space-y-1 text-sm">
            @if (bloques().length > 1) {
              @for (b of bloques(); track b.clave; let i = $index) {
                <div class="muted flex justify-between">
                  <span>{{ nombreBloque(b, i) }}</span>
                  <span class="money"
                    >Q{{
                      resumenGrupo(i)
                        ? restar(resumenGrupo(i)!.subtotal, resumenGrupo(i)!.descuento)
                        : '…'
                    }}</span
                  >
                </div>
              }
            }
            <div class="flex justify-between">
              <span>Suma de libros</span><span class="money">Q{{ cot()?.subtotal ?? '0.00' }}</span>
            </div>
            @if (cot()?.comboAplicado) {
              <div class="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>Descuento por combos completos</span
                ><span class="money">−Q{{ cot()!.descuentoCombo }}</span>
              </div>
            }
            @if (becas().length) {
              <div class="flex items-center justify-between gap-2 py-1">
                <label for="beca" class="muted">Beca</label>
                <select
                  id="beca"
                  class="input w-48"
                  [ngModel]="becaId()"
                  (ngModelChange)="elegirBeca($event)"
                >
                  <option [ngValue]="null">Sin beca</option>
                  @for (b of becas(); track b.id) {
                    <option [ngValue]="b.id">{{ textoBeca(b) }}</option>
                  }
                </select>
              </div>
            }
            @if (cot()?.beca; as bc) {
              <div class="flex justify-between text-emerald-600 dark:text-emerald-400">
                <span>{{ textoBeca(bc) }}</span><span class="money"
                  >−Q{{ cot()!.descuentoBeca }}</span
                >
              </div>
            }
            @if (cot()?.pagos; as p) {
              @if (p.recargo !== '0.00') {
                <div class="flex justify-between">
                  <span>Recargo por tarjeta</span><span class="money">Q{{ p.recargo }}</span>
                </div>
              }
            }
            <div
              class="flex justify-between border-t border-zinc-200 pt-2 text-lg font-semibold dark:border-zinc-800"
            >
              <span>Total a cobrar</span
              ><span class="money">Q{{ cot()?.pagos?.total ?? cot()?.aPagar ?? '0.00' }}</span>
            </div>
          </div>

          <div class="card space-y-3">
            @if (sinCobro()) {
              <p
                class="rounded-lg border border-emerald-400 p-2 text-sm dark:border-emerald-700"
                role="status"
              >
                La beca cubre el 100 %: no hay nada que cobrar. Registre la venta para entregar los
                libros.
              </p>
            }
            <div class="flex flex-wrap items-center justify-between gap-2" [hidden]="sinCobro()">
              <p class="font-medium">Cobro</p>
              <div class="flex flex-wrap justify-end gap-1">
                @for (m of metodos(); track m.id) {
                  <button
                    class="btn-ghost btn-sm"
                    [title]="totalCon(m.id) ? 'Total a cobrar: Q' + totalCon(m.id) : ''"
                    (click)="todoCon(m)"
                  >
                    Todo {{ m.nombre.toLowerCase() }}
                  </button>
                }
              </div>
            </div>
            @for (p of pagos(); track $index; let i = $index) {
              <div class="space-y-2 rounded-lg border border-zinc-200 p-3 dark:border-zinc-800">
                <div class="flex gap-2">
                  <select
                    class="input"
                    aria-label="Método"
                    [ngModel]="p.metodoPagoId"
                    (ngModelChange)="editarPago(i, { metodoPagoId: $event })"
                  >
                    @for (m of metodos(); track m.id) {
                      <option [ngValue]="m.id">
                        {{ m.nombre
                        }}{{ m.recargoPct !== '0.00' ? ' (+' + m.recargoPct + ' %)' : '' }}
                      </option>
                    }
                  </select>
                  <input
                    class="input w-32 text-right"
                    inputmode="decimal"
                    placeholder="Monto"
                    aria-label="Monto"
                    [id]="'monto' + i"
                    [ngModel]="p.montoBase"
                    (ngModelChange)="editarPago(i, { montoBase: $event })"
                  />
                  @if (pagos().length > 1) {
                    <button
                      class="btn-ghost btn-sm"
                      aria-label="Quitar pago"
                      (click)="quitarPago(i)"
                    >
                      ✕
                    </button>
                  }
                </div>
                @switch (codigo(p.metodoPagoId)) {
                  @case ('EFECTIVO') {
                    <div class="flex items-center gap-2">
                      <input
                        class="input w-32 text-right"
                        inputmode="decimal"
                        placeholder="Recibido"
                        aria-label="Recibido"
                        [id]="'rec' + i"
                        [ngModel]="p.recibido"
                        (ngModelChange)="editarPago(i, { recibido: $event })"
                      />
                      @if (p.recibido && calc(i)?.vuelto; as v) {
                        <span class="text-sm"
                          >Vuelto: <strong class="money">Q{{ v }}</strong></span
                        >
                      }
                    </div>
                  }
                  @case ('TARJETA') {
                    <div class="flex flex-wrap items-center gap-2">
                      <input
                        class="input w-40"
                        placeholder="Autorización / referencia"
                        aria-label="Referencia"
                        [id]="'ref' + i"
                        [ngModel]="p.referencia"
                        (ngModelChange)="editarPago(i, { referencia: $event })"
                      />
                      <select
                        class="input w-36"
                        aria-label="Medio"
                        [ngModel]="p.medio"
                        (ngModelChange)="editarPago(i, { medio: $event })"
                      >
                        <option value="">Medio…</option>
                        <option value="TERMINAL">Terminal</option>
                        <option value="LINK_PAGO">Link de pago</option>
                        <option value="OTRO">Otro</option>
                      </select>
                    </div>
                    @if (calc(i); as c) {
                      <p class="text-sm">
                        Cobrar con tarjeta: <strong class="money">Q{{ c.montoTotal }}</strong>
                        <span class="muted">(incluye recargo Q{{ c.recargo }})</span>
                      </p>
                    }
                  }
                  @default {
                    <input
                      class="input"
                      [placeholder]="
                        codigo(p.metodoPagoId) === 'DEPOSITO'
                          ? 'Número de boleta de depósito'
                          : 'Número de referencia'
                      "
                      aria-label="Referencia"
                      [id]="'ref' + i"
                      [ngModel]="p.referencia"
                      (ngModelChange)="editarPago(i, { referencia: $event })"
                    />
                  }
                }
              </div>
            }
            <div class="flex flex-wrap justify-between gap-2" [hidden]="sinCobro()">
              <button class="btn-ghost btn-sm" (click)="agregarPago()">
                + Otro método (pago mixto)
              </button>
              @if (faltante() !== '0.00' && faltante() !== null) {
                <button class="btn-ghost btn-sm" (click)="completar()">
                  Completar Q{{ faltante() }}
                </button>
              }
            </div>
            @for (e of erroresVisibles(); track e.error + e.message) {
              <p class="text-sm text-rose-600 dark:text-rose-400">{{ e.message }}</p>
            }
            @if (errorCotizar(); as e) {
              <p class="text-sm text-rose-600 dark:text-rose-400">{{ e }}</p>
            }
            <button
              class="btn-solid w-full py-3 text-base"
              [disabled]="!listoParaIntentar()"
              (click)="cobrar()"
            >
              {{
                sinCobro()
                  ? 'Registrar venta con beca'
                  : 'Cobrar Q' + (cot()?.pagos?.total ?? '0.00')
              }}
              (F9)
            </button>
          </div>
        </div>
      </div>
    }
  `,
})
export class PosComponent implements OnInit, OnDestroy {
  private readonly api = inject(VentasApi);
  private readonly catalogo = inject(CatalogoApi);
  private readonly admin = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  readonly auth = inject(AuthService);

  readonly cargando = signal(true);
  readonly procesando = signal(false);
  readonly turno = this.api.turno;

  // Apertura
  readonly cajas = signal<CajaDisponible[]>([]);
  readonly cajaId = signal<number | null>(null);
  readonly denominaciones = signal<Denominacion[]>([]);
  readonly cajaSel = computed(() => this.cajas().find((c) => c.id === this.cajaId()) ?? null);
  conteoApertura: { conteo: Conteo[]; total: string } = { conteo: [], total: '0.00' };
  obsApertura = '';

  // Venta
  private ciclo = new Date().getFullYear();
  private colegioId: number | null = null;
  private siguienteClave = 1;
  readonly grados = signal<Grado[]>([]);
  readonly combos = signal<Combo[]>([]);
  readonly precios = signal<FilaPrecio[]>([]);
  /** Un bloque por alumno; cada uno con sus libros, grado y licencia. */
  readonly bloques = signal<Bloque[]>([]);
  readonly entregarAhora = signal(true);
  readonly pagos = signal<PagoForm[]>([]);
  readonly cot = signal<Cotizacion | null>(null);
  readonly cotizando = signal(false);
  readonly comprobante = signal<Venta | null>(null);
  readonly empresa = signal<Empresa | null>(null);
  readonly autoImprimir = signal(leerAutoImprimir());

  readonly cliente = signal<Persona | null>(null);
  readonly hijos = signal<Alumno[]>([]);
  /** Ventas anteriores del cliente con libros por recoger. */
  readonly porRecoger = signal<FilaVenta[]>([]);
  /** Recargos vigentes (se muestran antes de agregar libros). */
  readonly metodosVigentes = signal<Metodo[]>([]);
  /** Disponible por libro en el colegio de la caja. */
  readonly disponibles = signal<Map<number, number>>(new Map());
  readonly hayRecargo = computed(() => this.metodosVigentes().some((m) => m.recargoPct !== '0.00'));
  private consumidorFinal: Persona | null = null;
  readonly busquedaCliente = signal('');
  readonly resultadosCliente = signal<Persona[]>([]);
  readonly nuevoCliente = signal(false);
  nc = { nombres: '', apellidos: '', nit: 'CF', telefono: '', correo: '', direccion: '' };
  /** Celular para completar un cliente que no lo tiene. */
  celular = '';
  readonly becas = signal<Beca[]>([]);
  readonly becaId = signal<number | null>(null);
  /** La beca cubre todo: no hay pagos que registrar. */
  readonly sinCobro = computed(() => this.cot()?.aPagar === '0.00' && this.hayLineas());
  /** El cliente elegido (que no es Consumidor Final) no tiene celular. */
  readonly sinCelular = computed(() => {
    const c = this.cliente();
    return !!c && c.id !== this.consumidorFinal?.id && !c.telefono?.trim();
  });
  private timerCliente?: ReturnType<typeof setTimeout>;

  private readonly cotizar$ = new Subject<void>();
  private sub?: Subscription;

  readonly metodos = computed<Metodo[]>(() => this.cot()?.metodos ?? []);
  readonly hayLineas = computed(() => this.bloques().some((b) => b.lineas.length));
  readonly faltante = computed(() => this.cot()?.pagos?.faltante ?? null);
  /** Con varios alumnos (o con licencia), cada uno necesita nombre. */
  readonly requiereNombre = computed(
    () => this.bloques().length > 1 || this.bloques().some((b) => !!b.licencia),
  );
  /** Ya se intentó cobrar: desde ahí se marcan en rojo los campos pendientes. */
  readonly intento = signal(false);
  /** Error al calcular (se muestra una sola vez junto al cobro, no como notificación). */
  readonly errorCotizar = signal<string | null>(null);
  /** Mientras falte dinero, "no cuadra" se muestra como ayuda en el botón Completar, no como error. */
  readonly erroresVisibles = computed(() => {
    const e = this.cot()?.errores ?? [];
    return this.pagos().some((p) => p.montoBase)
      ? e
      : e.filter((x) => x.error !== 'PAGOS_NO_CUADRAN');
  });
  /** El botón se habilita apenas hay libros: lo que falte se valida al pulsarlo (validarCobro). */
  readonly listoParaIntentar = computed(
    () => !this.procesando() && !this.cotizando() && this.hayLineas(),
  );
  /** Algún alumno sin libros: no se cotiza (el servidor lo rechazaría) hasta que tenga. */
  private readonly bloqueSinLibros = computed(() => this.bloques().some((b) => !b.lineas.length));

  ngOnInit() {
    this.sub = this.cotizar$
      .pipe(
        debounceTime(250),
        switchMap(() => {
          if (!this.hayLineas()) {
            this.cotizando.set(false);
            return of(null);
          }
          // Mientras un alumno no tenga libros no se recalcula: los demás totales no cambian.
          if (this.bloqueSinLibros()) return of(SIN_CAMBIO);
          return this.api.cotizar(this.input()).pipe(
            catchError((e) => {
              this.errorCotizar.set(mensajeError(e));
              return of(SIN_CAMBIO);
            }),
          );
        }),
      )
      .subscribe((c) => {
        this.cotizando.set(false);
        if (c === SIN_CAMBIO) return;
        if (c) this.errorCotizar.set(null);
        this.cot.set(c);
      });
    this.api.denominaciones().subscribe((d) => this.denominaciones.set(d));
    this.cargarTurno();
  }

  ngOnDestroy() {
    this.sub?.unsubscribe();
  }

  @HostListener('window:keydown', ['$event'])
  atajos(e: KeyboardEvent) {
    if (!this.turno()) return;
    if (e.key === 'F9') {
      e.preventDefault();
      if (this.listoParaIntentar()) this.cobrar();
    } else if (e.key === 'F2') {
      e.preventDefault();
      this.nuevaVenta();
    }
  }

  private cargarTurno() {
    this.cargando.set(true);
    this.api.turnoActual().subscribe({
      next: (r) => {
        const t = r.turno;
        if (t?.estado === 'EN_CIERRE') {
          this.router.navigate(['/pos/cierre']);
          return;
        }
        if (!t)
          this.api.cajasDisponibles().subscribe((c) => {
            this.cajas.set(c);
            if (c.length === 1) this.cajaId.set(c[0].id);
          });
        else this.prepararVenta(t.colegioId);
        this.cargando.set(false);
      },
      error: (e) => {
        this.toast.error(mensajeError(e));
        this.cargando.set(false);
      },
    });
  }

  fondoNormal(v: string) {
    return Number(v).toFixed(2);
  }

  abrir() {
    const caja = this.cajaSel();
    if (!caja) return;
    this.procesando.set(true);
    this.api
      .abrirTurno({
        cajaId: caja.id,
        conteo: this.conteoApertura.conteo,
        observacion: this.obsApertura.trim() || undefined,
      })
      .subscribe({
        next: () => {
          this.toast.ok(`Turno abierto en Caja ${caja.numero}`);
          this.procesando.set(false);
          this.cargarTurno();
        },
        error: (e) => {
          this.toast.error(mensajeError(e));
          this.procesando.set(false);
        },
      });
  }

  private prepararVenta(colegioId: number) {
    this.colegioId = colegioId;
    this.api
      .metodosPago()
      .subscribe((ms) =>
        this.metodosVigentes.set(
          ms.map((m) => ({ ...m, recargoPct: Number(m.recargoPct).toFixed(2) })),
        ),
      );
    this.cargarExistencias();
    this.catalogo.grados().subscribe((g) => this.grados.set(g.filter((x) => x.activo)));
    this.api.becas().subscribe((b) => this.becas.set(b));
    this.catalogo.cicloActual().subscribe((ciclo) => {
      this.ciclo = ciclo;
      this.catalogo
        .combos(colegioId, ciclo)
        .subscribe((c) => this.combos.set(c.filter((x) => x.activo)));
      this.catalogo.precios(colegioId, ciclo).subscribe((p) => this.precios.set(p.items));
    });
    this.admin.personas('consumidor final', 1, 5).subscribe((r) => {
      this.consumidorFinal = r.data.find((p) => p.nit === 'CF') ?? null;
    });
    this.nuevaVenta();
  }

  nuevaVenta() {
    this.comprobante.set(null);
    this.bloques.set([this.bloqueVacio()]);
    this.entregarAhora.set(true);
    this.cliente.set(null);
    this.hijos.set([]);
    this.porRecoger.set([]);
    this.busquedaCliente.set('');
    this.resultadosCliente.set([]);
    this.pagos.set([]);
    this.becaId.set(null);
    this.cot.set(null);
    this.intento.set(false);
    this.errorCotizar.set(null);
  }

  // ---------- cliente ----------
  buscarCliente(q: string) {
    this.busquedaCliente.set(q);
    clearTimeout(this.timerCliente);
    if (!q.trim()) {
      this.resultadosCliente.set([]);
      return;
    }
    this.timerCliente = setTimeout(
      () =>
        this.admin.personas(q.trim(), 1, 8).subscribe((r) => this.resultadosCliente.set(r.data)),
      250,
    );
  }
  elegirCliente(p: Persona) {
    this.cliente.set(p);
    this.resultadosCliente.set([]);
    this.busquedaCliente.set('');
    this.hijos.set([]);
    this.porRecoger.set([]);
    // El cliente genérico CF no: mostraría las compras de cualquiera.
    if (p.id !== this.consumidorFinal?.id)
      this.api
        .ventas({ clienteId: p.id, pendientesEntrega: true, limit: 5 })
        .subscribe((r) => this.porRecoger.set(r.data));
    this.api.alumnosDe(p.id).subscribe((h) => {
      this.hijos.set(h);
      // Un solo hijo registrado y la venta aún vacía: se precarga.
      const b = this.bloques();
      if (h.length === 1 && b.length === 1 && !b[0].nombres && !b[0].lineas.length)
        this.agregarHijo(h[0]);
    });
  }
  /** Abre el formulario de cliente nuevo con lo que se buscó (NIT o nombre) y cierra la lista. */
  abrirNuevoCliente() {
    const q = this.busquedaCliente().trim();
    const esNit = /^(cf|\d{1,12}k?)$/i.test(q.replace(/[\s-]/g, ''));
    this.nc = {
      nombres: esNit ? '' : q,
      apellidos: '',
      nit: esNit ? q.replace(/[\s-]/g, '').toUpperCase() : 'CF',
      telefono: '',
      correo: '',
      direccion: '',
    };
    clearTimeout(this.timerCliente);
    this.busquedaCliente.set('');
    this.resultadosCliente.set([]);
    this.nuevoCliente.set(true);
    setTimeout(() => document.getElementById('ncNombres')?.focus(), 50);
  }
  registrarCliente() {
    this.admin
      .crearPersona({
        nombres: this.nc.nombres.trim(),
        apellidos: this.nc.apellidos.trim(),
        nit: this.nc.nit.trim() || 'CF',
        ...(this.nc.telefono.trim() ? { telefono: this.nc.telefono.trim() } : {}),
        ...(this.nc.correo.trim() ? { correo: this.nc.correo.trim() } : {}),
        ...(this.nc.direccion.trim() ? { direccion: this.nc.direccion.trim() } : {}),
      })
      .subscribe({
        next: (p) => {
          this.elegirCliente(p);
          this.nuevoCliente.set(false);
          this.nc = {
            nombres: '',
            apellidos: '',
            nit: 'CF',
            telefono: '',
            correo: '',
            direccion: '',
          };
        },
        error: (e) => this.toast.error(mensajeError(e)),
      });
  }

  celularValido(t: string) {
    return /^[\d+\s-]{8,20}$/.test(t.trim());
  }
  guardarCelular() {
    const c = this.cliente();
    if (!c) return;
    this.procesando.set(true);
    this.admin.contactoPersona(c.id, { telefono: this.celular.trim() }).subscribe({
      next: (p) => {
        this.cliente.set(p);
        this.celular = '';
        this.procesando.set(false);
        this.toast.ok('Celular guardado');
      },
      error: (e) => {
        this.procesando.set(false);
        this.toast.error(mensajeError(e));
      },
    });
  }

  // ---------- becas ----------
  textoBeca(b: { nombre: string; porcentaje: string }) {
    const p = `${Number(b.porcentaje)} %`;
    return b.nombre.includes('%') ? b.nombre : `${b.nombre} (${p})`;
  }
  elegirBeca(id: number | null) {
    this.becaId.set(id);
    this.cotizar(true);
  }

  // ---------- información a la vista ----------
  /** Total si paga todo con ese método (del backend); null si aún no hay libros. */
  totalCon(metodoId: number) {
    return this.cot()?.totalSegunMetodo?.find((t) => t.metodoPagoId === metodoId)?.total ?? null;
  }
  private cargarExistencias() {
    if (!this.colegioId) return;
    this.api
      .existencias(this.colegioId)
      .subscribe((fs) => this.disponibles.set(new Map(fs.map((f) => [f.libroId, f.disponible]))));
  }
  textoDisponible(libroId: number) {
    const d = this.disponibles().get(libroId) ?? 0;
    return d > 0 ? `${d} disp.` : 'sin existencia';
  }

  // ---------- alumnos ----------
  private bloqueVacio(): Bloque {
    return {
      clave: this.siguienteClave++,
      alumnoId: null,
      nombres: '',
      apellidos: '',
      gradoId: null,
      comboId: null,
      licencia: '',
      lineas: [],
    };
  }
  agregarAlumno() {
    this.bloques.update((bs) => [...bs, this.bloqueVacio()]);
  }
  quitarAlumno(i: number) {
    this.bloques.update((bs) => bs.filter((_, j) => j !== i));
    this.cotizar(true);
  }
  enVenta(alumnoId: number) {
    return this.bloques().some((b) => b.alumnoId === alumnoId);
  }
  /** Agrega un alumno registrado del cliente (usa el primer bloque vacío si lo hay). */
  agregarHijo(h: Alumno) {
    const datos = { alumnoId: h.id, nombres: h.nombres, apellidos: h.apellidos };
    let i = this.bloques().findIndex((b) => !b.alumnoId && !b.nombres.trim() && !b.lineas.length);
    if (i < 0) {
      this.agregarAlumno();
      i = this.bloques().length - 1;
    }
    this.editarBloque(i, datos);
    if (h.gradoId) this.elegirGrado(i, h.gradoId);
  }
  editarBloque(i: number, cambio: Partial<Bloque>, recotizar = false) {
    if (cambio.licencia !== undefined) cambio.licencia = cambio.licencia.replace(/\s/g, '');
    this.bloques.update((bs) => bs.map((b, j) => (j === i ? { ...b, ...cambio } : b)));
    // El modo (con o sin alumnos) puede cambiar: se vuelve a cotizar.
    if (recotizar || cambio.nombres !== undefined) this.cotizar();
  }
  nombreBloque(b: Bloque, i: number) {
    return `${b.nombres} ${b.apellidos}`.trim() || `Alumno ${i + 1}`;
  }
  licenciaValida(l: string) {
    return LICENCIA.test(l);
  }
  resumenGrupo(i: number) {
    return this.cot()?.grupos?.find((g) => g.indice === i) ?? null;
  }
  restar(a: string, b: string) {
    return ((Math.round(Number(a) * 100) - Math.round(Number(b) * 100)) / 100).toFixed(2);
  }

  // ---------- libros ----------
  comboDe(gradoId: number) {
    return this.combos().find((c) => c.gradoId === gradoId) ?? null;
  }
  elegirGrado(i: number, gradoId: number | null) {
    const combo = gradoId ? this.comboDe(gradoId) : null;
    this.bloques.update((bs) =>
      bs.map((b, j) =>
        j !== i
          ? b
          : {
              ...b,
              gradoId,
              comboId: combo?.id ?? null,
              lineas: combo
                ? combo.libros.map((l) => ({
                    libroId: l.libroId,
                    titulo: l.titulo,
                    cantidad: l.cantidad,
                    ahora: this.entregarAhora(),
                  }))
                : b.lineas,
            },
      ),
    );
    if (combo) this.cotizar(true);
  }
  // ---------- buscador de libros ----------
  /** Bloque (alumno) cuyo buscador está abierto. */
  readonly libAbierto = signal<number | null>(null);
  readonly libTexto = signal('');
  readonly libActivo = signal(0);
  private timerCerrar?: ReturnType<typeof setTimeout>;
  /** Libros con precio que el alumno aún no lleva, filtrados por título, ISBN o editorial. */
  librosFiltrados(i: number) {
    const q = norm(this.libTexto());
    const todos = this.librosDisponibles(i);
    const r = q
      ? todos.filter((f) =>
          q
            .split(' ')
            .every((t) => norm(`${f.titulo} ${f.isbn ?? ''} ${f.editorial ?? ''}`).includes(t)),
        )
      : todos;
    return r.slice(0, 50);
  }
  hayDisponible(libroId: number) {
    return (this.disponibles().get(libroId) ?? 0) > 0;
  }
  abrirLibros(clave: number) {
    clearTimeout(this.timerCerrar);
    if (this.libAbierto() !== clave) {
      this.libTexto.set('');
      this.libActivo.set(0);
    }
    this.libAbierto.set(clave);
  }
  buscarLibro(clave: number, texto: string) {
    this.libAbierto.set(clave);
    this.libTexto.set(texto);
    this.libActivo.set(0);
  }
  cerrarLibros() {
    // Un instante: permite que el clic en la lista se procese antes de cerrarla.
    this.timerCerrar = setTimeout(() => this.libAbierto.set(null), 150);
  }
  elegirLibro(i: number, libroId: number) {
    this.agregar(i, libroId);
    // Queda abierto y vacío para seguir agregando libros con el teclado.
    this.libTexto.set('');
    this.libActivo.set(0);
  }
  teclaLibro(e: KeyboardEvent, i: number) {
    const lista = this.librosFiltrados(i);
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      this.libAbierto.set(this.bloques()[i].clave);
      this.libActivo.set(Math.min(this.libActivo() + 1, Math.max(0, lista.length - 1)));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      this.libActivo.set(Math.max(this.libActivo() - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const f = lista[this.libActivo()];
      if (f) this.elegirLibro(i, f.libroId);
    } else if (e.key === 'Escape') {
      this.libAbierto.set(null);
    }
  }
  librosDisponibles(i: number) {
    const usados = new Set(this.bloques()[i]?.lineas.map((l) => l.libroId));
    return this.precios().filter((f) => f.precio !== null && !usados.has(f.libroId));
  }
  private lineasDe(i: number, fn: (ls: Linea[]) => Linea[]) {
    this.bloques.update((bs) => bs.map((b, j) => (j === i ? { ...b, lineas: fn(b.lineas) } : b)));
    this.cotizar(true);
  }
  agregar(i: number, libroId: number | null) {
    const f = this.precios().find((x) => x.libroId === libroId);
    if (!f) return;
    this.lineasDe(i, (ls) => [
      ...ls,
      { libroId: f.libroId, titulo: f.titulo, cantidad: 1, ahora: this.entregarAhora() },
    ]);
  }
  quitar(i: number, j: number) {
    this.lineasDe(i, (ls) => ls.filter((_, k) => k !== j));
  }
  /** Libro con existencia en este colegio (se puede entregar ya o reservar). */
  conExistencia(i: number, libroId: number) {
    return this.planDe(i, libroId).some(
      (p) => p.estado === 'ENTREGADO' || p.estado === 'RESERVADO',
    );
  }
  entregaLibro(i: number, j: number, ahora: boolean) {
    this.bloques.update((bs) =>
      bs.map((b, k) =>
        k !== i ? b : { ...b, lineas: b.lineas.map((l, m) => (m === j ? { ...l, ahora } : l)) },
      ),
    );
    this.cotizar();
  }
  /** Atajo: marca o desmarca "se lleva ahora" en todos los libros. */
  entregarTodo(ahora: boolean) {
    this.entregarAhora.set(ahora);
    this.bloques.update((bs) =>
      bs.map((b) => ({ ...b, lineas: b.lineas.map((l) => ({ ...l, ahora })) })),
    );
    this.cotizar();
  }
  cambiarCantidad(i: number, j: number, v: number) {
    const n = Math.min(99, Math.max(1, Math.floor(Number(v) || 1)));
    this.lineasDe(i, (ls) => ls.map((l, k) => (k === j ? { ...l, cantidad: n } : l)));
  }
  planDe(i: number, libroId: number) {
    return (this.cot()?.lineas ?? []).filter(
      (l) => l.grupo === i && l.libroId === libroId && l.estado,
    );
  }
  errorDe(i: number, libroId: number) {
    return (
      this.cot()?.lineas.find((l) => l.grupo === i && l.libroId === libroId && l.error)?.error ??
      null
    );
  }
  precioDe(i: number, libroId: number) {
    return this.cot()?.lineas.find((l) => l.grupo === i && l.libroId === libroId)?.precio ?? '…';
  }
  subtotalDe(i: number, libroId: number) {
    const ls = this.planDe(i, libroId);
    if (!ls.length) return '…';
    // Solo para mostrar: suma de subtotales calculados por el backend.
    return (ls.reduce((a, l) => a + Math.round(Number(l.subtotal) * 100), 0) / 100).toFixed(2);
  }
  textoEstado(e: string | null) {
    return e ? (ESTADO_LINEA[e as keyof typeof ESTADO_LINEA]?.texto ?? e) : '';
  }
  badge(e: string | null) {
    return e ? (ESTADO_LINEA[e as keyof typeof ESTADO_LINEA]?.clase ?? 'badge') : 'badge';
  }

  // ---------- cobro ----------
  codigo(metodoId: number) {
    return this.metodos().find((m) => m.id === metodoId)?.codigo ?? '';
  }
  calc(i: number) {
    return this.cot()?.pagos?.pagos[i] ?? null;
  }
  todoCon(m: Metodo) {
    const aPagar = this.cot()?.aPagar;
    if (!aPagar) return;
    this.pagos.set([
      { metodoPagoId: m.id, montoBase: aPagar, recibido: '', referencia: '', medio: '' },
    ]);
    this.cotizar();
  }
  agregarPago() {
    const usado = new Set(this.pagos().map((p) => p.metodoPagoId));
    const m = this.metodos().find((x) => !usado.has(x.id)) ?? this.metodos()[0];
    if (!m) return;
    this.pagos.update((ps) => [
      ...ps,
      { metodoPagoId: m.id, montoBase: '', recibido: '', referencia: '', medio: '' },
    ]);
  }
  quitarPago(i: number) {
    this.pagos.update((ps) => ps.filter((_, j) => j !== i));
    this.cotizar();
  }
  editarPago(i: number, cambio: Partial<PagoForm>) {
    this.pagos.update((ps) => ps.map((p, j) => (j === i ? { ...p, ...cambio } : p)));
    this.cotizar();
  }
  /** Pone en el último pago lo que falta (usa el faltante calculado por el backend). */
  completar() {
    const f = this.faltante();
    const ps = this.pagos();
    if (!f || !ps.length) return;
    const i = ps.length - 1;
    const actual = Math.round(Number(ps[i].montoBase || 0) * 100);
    const nuevo = (actual + Math.round(Number(f) * 100)) / 100;
    this.editarPago(i, { montoBase: nuevo > 0 ? nuevo.toFixed(2) : '' });
  }

  /**
   * Venta "por alumno" salvo el caso simple: un único bloque sin nombre ni licencia
   * (p. ej. alguien que solo compra un libro); ese va como venta sin alumno.
   */
  private modoAlumnos() {
    const bs = this.bloques();
    return !(bs.length === 1 && !bs[0].alumnoId && !bs[0].nombres.trim() && !bs[0].licencia);
  }

  private input(): VentaInput {
    const recargo = new Map(this.metodos().map((m) => [m.id, m.recargoPct]));
    const pagos: PagoEntrada[] = this.pagos()
      .filter((p) => p.montoBase)
      .map((p) => ({
        metodoPagoId: p.metodoPagoId,
        montoBase: p.montoBase,
        ...(p.recibido ? { recibido: p.recibido } : {}),
        ...(p.referencia.trim() ? { referencia: p.referencia.trim() } : {}),
        ...(p.medio ? { medio: p.medio } : {}),
        // Recargo que el cajero está viendo; si cambió, el backend avisa (RECARGO_CAMBIO).
        ...(recargo.has(p.metodoPagoId) ? { recargoPct: recargo.get(p.metodoPagoId) } : {}),
      }));
    const lineas = (b: Bloque) =>
      b.lineas.map((l) => ({
        libroId: l.libroId,
        cantidad: l.cantidad,
        entregarAhora: l.ahora,
      }));
    const base = {
      entregarAhora: this.entregarAhora(),
      ...(this.becaId() ? { becaId: this.becaId()! } : {}),
      // Beca del 100 %: se cobra con una lista de pagos vacía.
      pagos: this.sinCobro() ? [] : this.pagos().length ? pagos : undefined,
    };
    if (!this.modoAlumnos()) {
      const b = this.bloques()[0];
      return { ...base, comboId: b?.comboId ?? undefined, lineas: b ? lineas(b) : [] };
    }
    return {
      ...base,
      alumnos: this.bloques().map((b) => ({
        ...(b.alumnoId
          ? { alumnoId: b.alumnoId }
          : { nombres: b.nombres.trim(), apellidos: b.apellidos.trim() }),
        ...(b.gradoId ? { gradoId: b.gradoId } : {}),
        ...(b.comboId ? { comboId: b.comboId } : {}),
        ...(b.licencia && LICENCIA.test(b.licencia) ? { licencia: b.licencia } : {}),
        lineas: lineas(b),
      })),
    };
  }

  /**
   * Pide la cotización al backend (con espera de 250 ms entre cambios).
   * Si cambiaron los libros y hay un solo pago (o ninguno), ese pago se ajusta al nuevo total.
   */
  cotizar(lineasCambiaron = false) {
    this.cotizando.set(true);
    if (
      lineasCambiaron &&
      this.pagos().length <= 1 &&
      this.hayLineas() &&
      !this.bloqueSinLibros()
    ) {
      this.api.cotizar({ ...this.input(), pagos: undefined }).subscribe({
        next: (c) => {
          // Se fija ya el nuevo total: de él depende si hay algo que cobrar (beca del 100 %).
          this.cot.set(c);
          if (c.aPagar === '0.00') {
            this.pagos.set([]);
            this.cotizar$.next();
            return;
          }
          const actual = this.pagos()[0];
          const metodoId =
            actual?.metodoPagoId ?? c.metodos.find((m) => m.codigo === 'EFECTIVO')?.id;
          if (metodoId)
            this.pagos.set([
              {
                ...(actual ?? { recibido: '', referencia: '', medio: '' }),
                metodoPagoId: metodoId,
                montoBase: c.aPagar,
              },
            ]);
          this.cotizar$.next();
        },
        error: (e) => {
          this.errorCotizar.set(mensajeError(e));
          this.cotizando.set(false);
        },
      });
      return;
    }
    this.cotizar$.next();
  }

  /** Campo pendiente de un alumno (para marcarlo en rojo después del primer intento). */
  falta(b: Bloque, que: 'nombre') {
    return que === 'nombre' && this.requiereNombre() && !b.alumnoId && !b.nombres.trim();
  }

  /**
   * Revisa todo antes de cobrar y devuelve lo PRIMERO que falta, con el campo donde se corrige.
   * Así el cajero ve un solo mensaje y el cursor queda en el lugar exacto.
   */
  private validarCobro(): { mensaje: string; campo?: string } | null {
    if (this.sinCelular()) return { mensaje: 'Escriba el celular del cliente', campo: 'celcli' };
    for (const [i, b] of this.bloques().entries()) {
      const quien = this.nombreBloque(b, i);
      if (this.falta(b, 'nombre'))
        return { mensaje: `Escriba el nombre del alumno ${i + 1}`, campo: 'an' + b.clave };
      if (!b.lineas.length)
        return { mensaje: `Agregue al menos un libro para ${quien}`, campo: 'lib' + b.clave };
      if (b.licencia && !LICENCIA.test(b.licencia))
        return { mensaje: `Licencia de ${quien}: solo números`, campo: 'al' + b.clave };
    }
    if (this.errorCotizar()) return { mensaje: this.errorCotizar()! };
    const c = this.cot();
    if (!c) return { mensaje: 'Espere a que se calcule el total' };
    if (!this.sinCobro() && !this.pagos().some((p) => p.montoBase))
      return { mensaje: 'Registre el pago (elija un método y el monto)', campo: 'monto0' };
    const e = c.errores[0];
    if (!e) return c.pagos || this.sinCobro() ? null : { mensaje: 'Registre el pago' };
    const ps = this.pagos();
    const idx = (f: (p: PagoForm) => boolean) => Math.max(0, ps.findIndex(f));
    switch (e.error) {
      case 'REFERENCIA_REQUERIDA': {
        const ref = new Set(
          this.metodos()
            .filter((m) => m.requiereReferencia)
            .map((m) => m.id),
        );
        return {
          mensaje: e.message,
          campo: 'ref' + idx((p) => ref.has(p.metodoPagoId) && !p.referencia.trim()),
        };
      }
      case 'MONTO_INSUFICIENTE':
        return {
          mensaje: e.message,
          campo: 'rec' + idx((p) => this.codigo(p.metodoPagoId) === 'EFECTIVO'),
        };
      case 'PAGOS_NO_CUADRAN':
      case 'MONTO_INVALIDO':
        return { mensaje: e.message, campo: 'monto' + (ps.length - 1) };
      default:
        return { mensaje: e.message };
    }
  }

  private enfocar(id?: string) {
    if (!id) return;
    // Tras pintar los cambios (Angular sin zone.js actualiza la vista un instante después).
    setTimeout(() => {
      const el = document.getElementById(id);
      el?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      el?.focus();
    }, 50);
  }

  cobrar() {
    this.intento.set(true);
    const pendiente = this.validarCobro();
    if (pendiente) {
      this.toast.error(pendiente.mensaje);
      this.enfocar(pendiente.campo);
      return;
    }
    const cliente = this.cliente() ?? this.consumidorFinal;
    if (!cliente) {
      this.toast.error('Elija un cliente');
      return;
    }
    const b = this.bloques()[0];
    this.procesando.set(true);
    this.api
      .crearVenta({
        ...this.input(),
        clienteId: cliente.id,
        ...(!this.modoAlumnos() && b?.gradoId ? { gradoId: b.gradoId } : {}),
      })
      .pipe(switchMap((v) => this.api.comprobante(v.id)))
      .subscribe({
        next: ({ venta, empresa }) => {
          this.procesando.set(false);
          this.empresa.set(empresa);
          this.comprobante.set(venta);
          this.toast.ok(`Venta ${venta.codigo} registrada`);
          if (this.autoImprimir()) setTimeout(() => this.imprimir(), 300);
          // Refresca existencias/precios para la siguiente venta.
          this.cargarExistencias();
          this.catalogo
            .precios(venta.colegioId, this.ciclo)
            .subscribe((p) => this.precios.set(p.items));
        },
        error: (e) => {
          this.procesando.set(false);
          this.toast.error(mensajeError(e));
          // CU-05 A2 / CU-04 A3: recargo o stock cambió → se recalcula y se avisa.
          this.cotizar();
        },
      });
  }

  cambiarAutoImprimir(v: boolean) {
    this.autoImprimir.set(v);
    try {
      localStorage.setItem(K_AUTO_IMPRIMIR, v ? '1' : '0');
    } catch {
      /* sin almacenamiento: solo dura esta sesión */
    }
  }

  imprimir() {
    window.print();
  }
}
