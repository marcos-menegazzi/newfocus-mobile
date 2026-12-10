import { ref } from 'vue'
import { query } from '../db/connection'
import { PENDENCIAS } from '../db/pendencias'
import { instalarAtualizacao, verificarAtualizacao, type InfoAtualizacao } from '../platform/atualizacao'
import { useConfirm } from './useConfirm'
import { useToast } from './useToast'

type Verificacao = { estado: 'verificando' | 'em-dia' } | { estado: 'falhou'; detalhe: string }

// Compartilhado entre o aviso (App) e a Configuração.
const disponivel = ref<InfoAtualizacao | null>(null)
const verificacao = ref<Verificacao | null>(null)
const instalando = ref(false)

function mensagem(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/** Motivos das pendências que existem agora (dados ainda não enviados ao servidor). */
async function pendenciasAtuais(): Promise<string[]> {
  const motivos: string[] = []
  for (const p of PENDENCIAS) {
    const [linha] = await query<{ n: number }>(`SELECT COUNT(*) AS n ${p.de}`)
    if (Number(linha?.n) > 0) motivos.push(p.motivo)
  }
  return motivos
}

/** Atualização do app desktop: verificada ao abrir (sem avisar de falhas) ou a pedido. */
export function useAtualizacao() {
  const { confirmar } = useConfirm()
  const { notify } = useToast()

  async function verificar(manual: boolean): Promise<void> {
    if (verificacao.value?.estado === 'verificando') return
    verificacao.value = manual ? { estado: 'verificando' } : null
    try {
      disponivel.value = await verificarAtualizacao()
      verificacao.value = manual && !disponivel.value ? { estado: 'em-dia' } : null
    } catch (e) {
      verificacao.value = manual ? { estado: 'falhou', detalhe: mensagem(e) } : null
    }
  }

  async function instalar(): Promise<void> {
    if (instalando.value) return
    instalando.value = true
    try {
      const motivos = await pendenciasAtuais()
      if (motivos.length > 0) {
        const versao = disponivel.value?.versao
        const ok = await confirmar({
          title: versao ? `Instalar a versão ${versao}?` : 'Instalar a atualização?',
          message: `${motivos.join('\n')}\nEles ficam guardados e são enviados na próxima sincronização.`,
          confirmLabel: 'Instalar e reiniciar',
        })
        if (!ok) return
      }
      await instalarAtualizacao()
    } catch (e) {
      notify(mensagem(e), 'error')
    } finally {
      instalando.value = false
    }
  }

  return { disponivel, verificacao, instalando, verificar, instalar }
}
