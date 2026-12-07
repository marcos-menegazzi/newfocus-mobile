<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import DesktopGrupo from '../components/desktop/DesktopGrupo.vue'
import { RouterLink, useRouter } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import Icon from '../components/Icon.vue'
import AvisoImportacao from '../components/AvisoImportacao.vue'
import Meter from '../components/Meter.vue'
import StatusChip from '../components/StatusChip.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingState from '../components/LoadingState.vue'
import { query } from '../db/connection'
import { formatReal, mudadata } from '../lib/format'
import { periodoMes } from '../lib/periodo'
import { indicadores } from '../services/indicadores'
import { useAoVoltar } from '../composables/useAoVoltar'
import { useLastSync } from '../composables/useLastSync'
import { useAuthStore } from '../stores/auth'
import { APP_VERSION, VERSAO_COMPILACAO } from '../lib/appInfo'
import { SINC_ATRASADA_MS, tempoDesde } from '../lib/tempo'
import { useToast } from '../composables/useToast'
import { useDesktop } from '../composables/useDesktop'
import { useTelaLarga } from '../composables/useTelaLarga'

interface CountRow { total: number }
interface PedidoRow {
  idpedido: number
  numpedido: string
  fantasia: string
  total: number
  data: string
  status: string
  itens: number
}

const { lastSync, sincronizadoEm } = useLastSync()
const auth = useAuthStore()
const { notify } = useToast()
const router = useRouter()

// Desktop: com o menu fixo (janela a partir de 1024 px) os últimos pedidos viram tabela, como
// em Pedidos. Abaixo disso o conteúdo tem 672 px e a lista lê melhor que uma tabela apertada.
const desktop = useDesktop()
const { telaLarga } = useTelaLarga()
const tabela = computed(() => desktop && telaLarga.value)
const acao = desktop ? 'Clique' : 'Toque'

const loading = ref(true)
const totalClientes = ref(0)
const clientesPositivados = ref(0)
const vendasTotal = ref(0)
const vendasQtd = ref(0)
const totalProdutos = ref(0)
const produtosPositivados = ref(0)
const pendencia = ref(0)
const ultimosPedidos = ref<PedidoRow[]>([])

const nomeMes = () => new Intl.DateTimeFormat('pt-BR', { month: 'long' }).format(new Date())
const mes = ref(nomeMes())

function pct(a: number, b: number): string {
  return b > 0 ? `${Math.round((a / b) * 100)}%` : '0%'
}

const iniciais = computed(() => (auth.usuario?.usuario ?? '').trim().slice(0, 2).toUpperCase())

// Relógio da tela: atualiza ao abrir e ao voltar para o início.
const agora = ref(new Date())

// Uma linha diz tudo da sincronização: pedidos esperando envio vêm primeiro; depois, se está
// atrasada (ou nunca foi feita); senão, há quanto tempo foi. Amarelo sempre com ícone e texto.
const sinc = computed(() => {
  const em = sincronizadoEm.value
  const quando = em ? `Última ${tempoDesde(em, agora.value)}` : 'Nunca sincronizado'
  if (pendencia.value > 0) {
    const n = pendencia.value
    return { alerta: true, icon: 'send', titulo: `${n} ${n === 1 ? 'pedido aguardando' : 'pedidos aguardando'} envio`, detalhe: `${quando}. ${acao} para sincronizar.` }
  }
  if (!em) return { alerta: true, icon: 'alert', titulo: 'Nunca sincronizado', detalhe: `${acao} para baixar clientes e produtos.` }
  const titulo = `Sincronizado ${tempoDesde(em, agora.value)}`
  if (agora.value.getTime() - em.getTime() >= SINC_ATRASADA_MS) {
    return { alerta: true, icon: 'alert', titulo, detalhe: 'Preços e clientes podem estar desatualizados.' }
  }
  return { alerta: false, icon: 'sync', titulo, detalhe: lastSync.value }
})

const vendasLabel = computed(() => `${vendasQtd.value} ${vendasQtd.value === 1 ? 'pedido faturado' : 'pedidos faturados'}`)

async function carregar() {
  mes.value = nomeMes()
  agora.value = new Date()
  try {
    const [ind, [pend]] = await Promise.all([
      indicadores(periodoMes()),
      query<CountRow>(`SELECT COUNT(*) AS total FROM ped WHERE status = 'F'`),
    ])
    ultimosPedidos.value = await query<PedidoRow>(`SELECT p.*, c.fantasia, (SELECT COUNT(*) FROM mped m WHERE m.numpedido = p.numpedido) AS itens FROM ped p, clifor c WHERE c.codigo = p.clifor ORDER BY p.idpedido DESC LIMIT 10`)

    totalClientes.value = ind.totalClientes
    clientesPositivados.value = ind.clientesPositivados
    vendasTotal.value = ind.vendasTotal
    vendasQtd.value = ind.vendasQtd
    totalProdutos.value = ind.totalProdutos
    produtosPositivados.value = ind.produtosPositivados
    pendencia.value = pend?.total ?? 0
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Erro ao carregar', 'error')
  } finally {
    loading.value = false
  }
}

onMounted(carregar)
useAoVoltar(carregar)
</script>

<template>
  <AppShell title="Início">
    <div class="page">
      <AvisoImportacao />
      <!-- Muitos vendedores recebem o aparelho já logado: usuário e versão ficam à vista. -->
      <!-- Desktop: conta e sincronização numa faixa; indicadores com os atalhos à direita; pedidos embaixo. -->
      <section class="panel overflow-hidden desk:lg:flex desk:lg:items-stretch" aria-label="Conta e sincronização">
        <div class="flex items-center gap-3 px-4 py-3 desk:lg:w-[24rem] desk:lg:shrink-0 desk:lg:gap-4 desk:lg:px-5">
          <span class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-50 text-sm font-semibold text-brand-600" aria-hidden="true">
            {{ iniciais }}
          </span>
          <p class="min-w-0 flex-1">
            <span class="block meta text-xs">Conectado como</span>
            <span class="block truncate text-[15px] font-semibold">{{ auth.usuario?.usuario }}</span>
          </p>
          <p class="shrink-0 text-right">
            <span class="block meta text-xs">Versão</span>
            <span class="block text-[13px] font-medium tabular-nums text-ink-700">{{ APP_VERSION }} ({{ VERSAO_COMPILACAO }})</span>
          </p>
        </div>
        <RouterLink
          :to="{ name: 'sync' }"
          class="list-row flex items-center gap-3 border-t desk:lg:flex-1 desk:lg:min-w-0 desk:lg:border-t-0 desk:lg:border-l desk:lg:px-5"
          :class="sinc.alerta ? 'border-sun-400/40 bg-sun-100 text-sun-800 active:brightness-95' : 'border-ink-100'"
        >
          <span
            class="flex h-10 w-10 shrink-0 items-center justify-center rounded-full"
            :class="sinc.alerta ? 'bg-sun-400/25' : 'bg-ink-50 text-ink-700'"
            aria-hidden="true"
          >
            <Icon :name="sinc.icon" :size="20" />
          </span>
          <span class="min-w-0 flex-1">
            <span class="block text-[15px] font-semibold">{{ sinc.titulo }}</span>
            <span class="block text-[13px] tabular-nums" :class="sinc.alerta ? '' : 'text-ink-500'">{{ sinc.detalhe }}</span>
          </span>
          <Icon name="chevron-right" :size="20" class="shrink-0 opacity-70" />
        </RouterLink>
      </section>

      <DesktopGrupo class="space-y-4 md:space-y-0 md:grid md:grid-cols-[minmax(0,1fr)_16rem] md:gap-4">
        <section class="rounded-3xl on-navy bg-brand-600 text-cream px-5 pt-5 pb-6" aria-labelledby="hero-title" :aria-busy="loading">
          <p id="hero-title" class="text-cream-dim text-[15px]">Vendas faturadas em {{ mes }}</p>
          <p class="mt-2 flex items-baseline gap-1.5">
            <span class="text-cream-dim text-xl font-medium">R$</span>
            <span v-if="loading" class="skeleton h-11 w-44" aria-hidden="true" />
            <span v-else class="figure text-[44px] sm:text-[52px] break-all">{{ formatReal(vendasTotal) }}</span>
          </p>
          <p class="mt-1.5 text-cream-dim text-sm min-h-5">{{ loading ? 'Calculando…' : vendasLabel }}</p>

          <div class="mt-6 grid grid-cols-1 min-[420px]:grid-cols-2 gap-x-6 gap-y-5">
            <div>
              <div class="flex items-baseline justify-between gap-2 mb-2">
                <span class="text-sm">Clientes positivados</span>
                <span class="text-sm font-semibold tabular-nums">{{ loading ? '' : pct(clientesPositivados, totalClientes) }}</span>
              </div>
              <Meter tone="dark" :value="clientesPositivados" :max="totalClientes" label="Clientes positivados no mês" />
              <p class="mt-1.5 text-xs text-cream-dim tabular-nums min-h-4"><template v-if="!loading">{{ clientesPositivados }} de {{ totalClientes }}</template></p>
            </div>
            <div>
              <div class="flex items-baseline justify-between gap-2 mb-2">
                <span class="text-sm">Produtos positivados</span>
                <span class="text-sm font-semibold tabular-nums">{{ loading ? '' : pct(produtosPositivados, totalProdutos) }}</span>
              </div>
              <Meter tone="dark" :value="produtosPositivados" :max="totalProdutos" label="Produtos positivados no mês" />
              <p class="mt-1.5 text-xs text-cream-dim tabular-nums min-h-4"><template v-if="!loading">{{ produtosPositivados }} de {{ totalProdutos }}</template></p>
            </div>
          </div>
        </section>

        <div class="grid grid-cols-3 gap-2 desk:md:grid-cols-1 desk:md:grid-rows-3">
          <RouterLink :to="{ name: 'pedido-novo' }" class="btn btn-primary flex-col gap-1 min-h-18 px-2 py-2 text-sm leading-tight text-center whitespace-normal desk:md:flex-row desk:md:justify-start desk:md:gap-3 desk:md:px-5 desk:md:text-[15px] desk:md:text-left">
            <Icon name="cart" :size="22" />
            Novo pedido
          </RouterLink>
          <RouterLink :to="{ name: 'cliente-novo' }" class="btn btn-secondary flex-col gap-1 min-h-18 px-2 py-2 text-sm leading-tight text-center whitespace-normal desk:md:flex-row desk:md:justify-start desk:md:gap-3 desk:md:px-5 desk:md:text-[15px] desk:md:text-left">
            <Icon name="user-plus" :size="22" />
            Novo cliente
          </RouterLink>
          <RouterLink :to="{ name: 'agenda' }" class="btn btn-secondary flex-col gap-1 min-h-18 px-2 py-2 text-sm leading-tight text-center whitespace-normal desk:md:flex-row desk:md:justify-start desk:md:gap-3 desk:md:px-5 desk:md:text-[15px] desk:md:text-left">
            <Icon name="calendar" :size="22" />
            Agenda
          </RouterLink>
        </div>
      </DesktopGrupo>

    <section>
      <div class="flex items-center justify-between mb-1 px-1">
        <h2 class="section-title">Últimos pedidos</h2>
        <RouterLink :to="{ name: 'pedidos' }" class="link inline-flex min-h-11 items-center">Ver todos</RouterLink>
      </div>
      <LoadingState v-if="loading" :rows="4" label="Carregando pedidos…" />
      <div v-else-if="ultimosPedidos.length === 0" class="panel">
        <EmptyState icon="orders" label="Nenhum pedido ainda" hint="Os pedidos que você criar aparecem aqui.">
          <RouterLink :to="{ name: 'pedido-novo' }" class="btn btn-tonal btn-sm">Criar pedido</RouterLink>
        </EmptyState>
      </div>
      <div v-else-if="tabela" class="panel overflow-x-auto">
        <table class="tabela">
          <thead>
            <tr>
              <th scope="col">Nº</th>
              <th scope="col">Data</th>
              <th scope="col">Cliente</th>
              <th scope="col" class="text-right">Itens</th>
              <th scope="col" class="text-right">Total</th>
              <th scope="col">Situação</th>
            </tr>
          </thead>
          <tbody>
            <tr
              v-for="pedido in ultimosPedidos"
              :key="pedido.idpedido"
              class="cursor-pointer"
              @click="router.push({ name: 'pedido-edit', params: { numpedido: pedido.numpedido } })"
            >
              <td>
                <RouterLink
                  :to="{ name: 'pedido-edit', params: { numpedido: pedido.numpedido } }"
                  class="font-semibold tabular-nums hover:underline"
                  :aria-label="`Abrir pedido ${pedido.numpedido}`"
                  @click.stop
                >{{ pedido.numpedido }}</RouterLink>
              </td>
              <td class="tabular-nums whitespace-nowrap">{{ mudadata(pedido.data) }}</td>
              <td class="w-full max-w-0"><span class="block truncate font-medium">{{ pedido.fantasia }}</span></td>
              <td class="text-right tabular-nums">{{ pedido.itens }}</td>
              <td class="text-right font-semibold tabular-nums whitespace-nowrap">R$ {{ formatReal(pedido.total) }}</td>
              <td><StatusChip :status="pedido.status" :itens="pedido.itens" /></td>
            </tr>
          </tbody>
        </table>
      </div>
      <ul v-else class="list">
        <li v-for="pedido in ultimosPedidos" :key="pedido.idpedido">
          <RouterLink
            :to="{ name: 'pedido-edit', params: { numpedido: pedido.numpedido } }"
            class="list-row flex items-center justify-between gap-3"
          >
            <div class="min-w-0">
              <p class="text-[15px] font-medium leading-snug line-clamp-2">{{ pedido.fantasia }}</p>
              <p class="meta tabular-nums">Nº {{ pedido.numpedido }}, {{ mudadata(pedido.data) }}</p>
            </div>
            <div class="flex flex-col items-end gap-1 shrink-0">
              <p class="text-[15px] font-semibold tabular-nums">R$ {{ formatReal(pedido.total) }}</p>
              <StatusChip :status="pedido.status" :itens="pedido.itens" />
            </div>
          </RouterLink>
        </li>
      </ul>
    </section>

    </div>
  </AppShell>
</template>
