import { effect, inject, Injectable, NgZone, signal, untracked } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { environment } from '../../../environments/environment';
import { AuthService } from './auth.service';

const K_ACTIVIDAD = 'svi.actividad';
/**
 * Eventos de actividad y sus opciones. keydown/pointerdown/mousemove SIN `passive`: un listener
 * pasivo en window anula el preventDefault() de los demás (rompería los atajos F2/F9 del POS).
 */
const EVENTOS: [string, AddEventListenerOptions | undefined][] = [
  ['pointerdown', undefined],
  ['keydown', undefined],
  ['mousemove', undefined],
  ['wheel', { passive: true }],
  ['touchstart', { passive: true }],
  ['scroll', { passive: true, capture: true }],
];
const REVISION_MS = 20_000;
/** Mínimo entre dos registros de actividad (throttle; evita escribir en cada mousemove). */
const THROTTLE_MS = 1_000;
/** Tope del intervalo del ping de keepalive; con límites cortos se usa límite / 4. */
const KEEPALIVE_MAX_MS = 5 * 60_000;

// sessionStorage puede lanzar (modo privado, bloqueado): sin él se usa solo la marca en memoria.
const leer = () => {
  try {
    return sessionStorage.getItem(K_ACTIVIDAD);
  } catch {
    return null;
  }
};
const escribir = (v: string) => {
  try {
    sessionStorage.setItem(K_ACTIVIDAD, v);
  } catch {
    /* ignorado */
  }
};
const borrar = () => {
  try {
    sessionStorage.removeItem(K_ACTIVIDAD);
  } catch {
    /* ignorado */
  }
};

/**
 * Cierra la sesión tras `auth.limiteInactividadSeg` sin interacción del usuario.
 * La última actividad vive en sessionStorage (recargar no reinicia el contador) y se compara
 * con timestamps, no con un setTimeout único, porque el equipo puede suspenderse.
 * Mientras el usuario trabaja sin llamar a la API, un GET /auth/perfil mantiene viva la sesión
 * en el servidor (que también expira por inactividad).
 */
@Injectable({ providedIn: 'root' })
export class InactividadService {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly zone = inject(NgZone);

  /** Aviso para mostrar en el login tras un cierre por inactividad. */
  readonly aviso = signal<string | null>(null);

  private ultimaActividad = 0;
  private ultimoContactoApi = Date.now();
  private intervalo: ReturnType<typeof setInterval> | null = null;
  private activo = false;

  constructor() {
    effect(() => {
      const autenticado = this.auth.autenticado();
      untracked(() => (autenticado ? this.iniciar() : this.detener()));
    });
  }

  /** Lo llama el interceptor cuando el servidor cerró la sesión antes que la revisión local. */
  avisarSesionExpirada() {
    this.aviso.set('Tu sesión expiró. Vuelve a iniciar sesión.');
  }

  /** Lo llama el interceptor en cada petición a nuestra API que no sea de segundo plano. */
  registrarContactoApi() {
    this.ultimoContactoApi = Date.now();
  }

  private iniciar() {
    if (this.activo) return;
    this.activo = true;
    this.aviso.set(null);
    const guardada = Number(leer());
    this.ultimaActividad = guardada > 0 ? guardada : Date.now();
    if (!(guardada > 0)) escribir(String(this.ultimaActividad));
    if (this.revisar()) return;
    this.zone.runOutsideAngular(() => {
      EVENTOS.forEach(([e, o]) => window.addEventListener(e, this.alActividad, o));
      document.addEventListener('visibilitychange', this.alVolver);
      window.addEventListener('focus', this.alVolver);
      this.intervalo = setInterval(() => this.revisar(), REVISION_MS);
    });
  }

  private detener() {
    if (!this.activo) return;
    this.activo = false;
    EVENTOS.forEach(([e, o]) => window.removeEventListener(e, this.alActividad, o));
    document.removeEventListener('visibilitychange', this.alVolver);
    window.removeEventListener('focus', this.alVolver);
    if (this.intervalo) clearInterval(this.intervalo);
    this.intervalo = null;
    borrar();
  }

  private readonly alActividad = () => {
    const ahora = Date.now();
    if (ahora - this.ultimaActividad < THROTTLE_MS) return;
    this.ultimaActividad = ahora;
    escribir(String(ahora));
  };

  private readonly alVolver = () => {
    if (document.visibilityState === 'visible') this.revisar();
  };

  /** Devuelve true si cerró la sesión. */
  private revisar(): boolean {
    const ahora = Date.now();
    const limiteMs = this.auth.limiteInactividadSeg * 1000;
    // La marca guardada sobrevive a la recarga de la pestaña (sessionStorage es por pestaña).
    const guardada = Number(leer());
    if (guardada > this.ultimaActividad) this.ultimaActividad = guardada;

    if (ahora - this.ultimaActividad >= limiteMs) {
      this.expirar(limiteMs);
      return true;
    }
    if (
      this.ultimaActividad > this.ultimoContactoApi &&
      ahora - this.ultimoContactoApi >= Math.min(KEEPALIVE_MAX_MS, limiteMs / 4)
    ) {
      this.ultimoContactoApi = ahora;
      // El interceptor gestiona token/refresh; un fallo definitivo cierra la sesión allí.
      this.http.get(`${environment.apiUrl}/auth/perfil`).subscribe({ error: () => undefined });
    }
    return false;
  }

  private expirar(limiteMs: number) {
    const min = Math.round(limiteMs / 60_000);
    this.detener();
    this.zone.run(() => {
      this.aviso.set(
        `Tu sesión se cerró tras ${min} ${min === 1 ? 'minuto' : 'minutos'} de inactividad. Vuelve a iniciar sesión.`,
      );
      this.auth.logout(true);
    });
  }
}
