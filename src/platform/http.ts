// HTTP fora da webview (sem CORS). No celular é o CapacitorHttp; no desktop, o plugin HTTP
// do Tauri. Os serviços usam a mesma interface do CapacitorHttp nos dois.
import { CapacitorHttp, type HttpOptions, type HttpResponse } from '@capacitor/core'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { ehDesktop } from './index'

// Sem readTimeout, o mesmo limite do SOAP (acima dos 110 s do ASP.NET).
const LEITURA_PADRAO_MS = 120000

function corpo(data: unknown): string | undefined {
  if (data === undefined || data === null) return undefined
  return typeof data === 'string' ? data : JSON.stringify(data)
}

async function desktop(method: 'GET' | 'POST', o: HttpOptions): Promise<HttpResponse> {
  const abortar = new AbortController()
  const prazo = setTimeout(() => abortar.abort(), o.readTimeout ?? LEITURA_PADRAO_MS)
  try {
    const res = await tauriFetch(o.url, {
      method,
      headers: o.headers,
      body: corpo(o.data),
      connectTimeout: o.connectTimeout,
      signal: abortar.signal,
    })
    const texto = await res.text()
    let data: unknown = texto
    if (o.responseType === 'json' || res.headers.get('content-type')?.includes('application/json')) {
      try {
        data = JSON.parse(texto)
      } catch {
        // Corpo que não é JSON (erro do servidor, limite atingido): segue o texto.
      }
    }
    return { status: res.status, headers: Object.fromEntries(res.headers.entries()), url: o.url, data }
  } catch (e) {
    // Mesma mensagem do CapacitorHttp: quem chama já reconhece /timed? ?out/i.
    if (abortar.signal.aborted) throw new Error('Request timed out')
    throw e
  } finally {
    clearTimeout(prazo)
  }
}

export const http = {
  get(o: HttpOptions): Promise<HttpResponse> {
    return ehDesktop() ? desktop('GET', o) : CapacitorHttp.get(o)
  },
  post(o: HttpOptions): Promise<HttpResponse> {
    return ehDesktop() ? desktop('POST', o) : CapacitorHttp.post(o)
  },
}
