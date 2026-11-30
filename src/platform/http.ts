// HTTP fora da webview (sem CORS). No celular é o CapacitorHttp; no desktop, o plugin HTTP
// do Tauri. Os serviços usam a mesma interface do CapacitorHttp nos dois.
import { CapacitorHttp, type HttpOptions, type HttpResponse } from '@capacitor/core'
import { fetch as tauriFetch } from '@tauri-apps/plugin-http'
import { ehDesktop } from './index'

// Sem readTimeout, o mesmo limite do SOAP (acima dos 110 s do ASP.NET).
const LEITURA_PADRAO_MS = 120000

export const SEM_CONEXAO = 'Não foi possível conectar ao servidor. Confira o endereço do servidor e a conexão com a internet.'

function corpo(data: unknown): string | undefined {
  if (data === undefined || data === null) return undefined
  return typeof data === 'string' ? data : JSON.stringify(data)
}

/** Lê o corpo em pedaços, avisando a cada um; para assim que o sinal abortar. */
async function lerCorpo(res: Response, chegou: () => void, sinal: AbortSignal): Promise<string> {
  if (!res.body) return res.text()
  const leitor = res.body.getReader()
  const decodificador = new TextDecoder()
  const abortado = new Promise<never>((_, rejeitar) => {
    sinal.addEventListener('abort', () => rejeitar(new DOMException('aborted', 'AbortError')), { once: true })
  })
  abortado.catch(() => {})
  let texto = ''
  try {
    for (;;) {
      const { done, value } = await Promise.race([leitor.read(), abortado])
      if (done) break
      chegou()
      texto += decodificador.decode(value, { stream: true })
    }
  } catch (e) {
    leitor.cancel().catch(() => {})
    throw e
  }
  return texto + decodificador.decode()
}

async function desktop(method: 'GET' | 'POST', o: HttpOptions): Promise<HttpResponse> {
  const abortar = new AbortController()
  const limite = o.readTimeout ?? LEITURA_PADRAO_MS
  let prazo: ReturnType<typeof setTimeout> | undefined
  // Como o readTimeout do celular: tempo máximo sem receber nada, renovado a cada pedaço
  // recebido (resposta grande em conexão lenta não é cortada no meio).
  const renovar = () => {
    clearTimeout(prazo)
    prazo = setTimeout(() => abortar.abort(), limite)
  }
  renovar()
  try {
    const res = await tauriFetch(o.url, {
      method,
      headers: o.headers,
      body: corpo(o.data),
      connectTimeout: o.connectTimeout,
      signal: abortar.signal,
    })
    renovar()
    const texto = await lerCorpo(res, renovar, abortar.signal)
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
    // O plugin rejeita com o texto do erro do Rust (DNS, conexão recusada, TLS, escopo).
    console.error('Falha na requisição HTTP', o.url, e)
    throw new Error(SEM_CONEXAO, { cause: e })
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
