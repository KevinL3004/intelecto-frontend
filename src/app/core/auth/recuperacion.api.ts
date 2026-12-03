import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { environment } from '../../../environments/environment';

/** Endpoints públicos (sin sesión): solicitar el enlace y fijar la nueva contraseña. */
@Injectable({ providedIn: 'root' })
export class RecuperacionApi {
  private readonly http = inject(HttpClient);
  private readonly api = environment.apiUrl;

  /** Responde siempre 202, exista o no la cuenta. */
  solicitar(identificador: string) {
    return this.http.post<void>(`${this.api}/auth/recuperar`, { identificador });
  }

  /** 204 si va bien; 400 con `error: 'TOKEN_INVALIDO'` si el enlace no sirve; 400 `PASSWORD_DEBIL` si no cumple la política. */
  restablecer(token: string, nueva: string) {
    return this.http.post<void>(`${this.api}/auth/restablecer`, { token, nueva });
  }
}
