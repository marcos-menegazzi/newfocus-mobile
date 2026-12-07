<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import { useAoVoltar } from '../composables/useAoVoltar'
import { useFilters } from '../composables/useFilters'
import { useDesktop } from '../composables/useDesktop'
import { useListaProgressiva } from '../composables/useListaProgressiva'
import { RouterLink } from 'vue-router'
import AppShell from '../components/AppShell.vue'
import EmptyState from '../components/EmptyState.vue'
import LoadingState from '../components/LoadingState.vue'
import FilterButton from '../components/FilterButton.vue'
import FilterChips, { type Chip } from '../components/FilterChips.vue'
import Icon from '../components/Icon.vue'
import PositivadoChip from '../components/PositivadoChip.vue'
import SelectField from '../components/SelectField.vue'
import SearchField from '../components/SearchField.vue'
import Segmented from '../components/Segmented.vue'
import Sheet from '../components/Sheet.vue'
import PainelFiltros from '../components/desktop/PainelFiltros.vue'
import { buscarClientes, type ClienteRow } from '../services/clientes'
import { periodoMes } from '../lib/periodo'
import { abrirSeletor } from '../lib/picker'
import { call } from '../services/sync/context'
import { childText, linhas } from '../services/sync/helpers'
import { text } from '../services/soap'
import { openPdf, pdfUrl } from '../services/files'
import { useAuthStore } from '../stores/auth'
import { useToast } from '../composables/useToast'

const COL_OPTIONS = [
  { value: 'fantasia', label: 'Nome fantasia' },
  { value: 'razao', label: 'Razão social' },
  { value: 'codigo', label: 'Código' },
  { value: 'cnpj', label: 'CNPJ/CPF' },
  { value: 'cidade', label: 'Cidade' },
  { value: 'estado', label: 'Estado (UF)' },
]

const POSITIVADO_OPTIONS = [
  { value: 'todos', label: 'Todos' },
  { value: 'positivados', label: 'Positivados' },
  { value: 'nao', label: 'Não positivados' },
]

interface GarantiaRow {
  codigo: string
  produto: string
  nota: string
  disposicao: string
  defeito_in: string
  defeito_ex: string
  obs: string
}

const auth = useAuthStore()
const { notify } = useToast()

const DEFAULTS = { col: 'fantasia', positivado: 'todos', titulos: false }
// No desktop os filtros ficam numa barra na página (PainelFiltros), sem o botão Filtros.
const desktop = useDesktop()
const { filtros, draft, show: showFiltros, abrir: abrirFiltros, aplicar: aplicarFiltros, limpar: limparFiltros, remover: removerFiltro } =
  useFilters(DEFAULTS, () => buscar())

const search = ref('')
const clientes = ref<ClienteRow[]>([])
const { visiveis, temMais } = useListaProgressiva(clientes)
const loading = ref(false)
const searched = ref(false)

const colLabel = (v: string) => COL_OPTIONS.find((o) => o.value === v)?.label ?? v
const placeholder = computed(() => `Buscar por ${colLabel(filtros.col).toLowerCase()}`)

const chips = computed<Chip[]>(() => {
  const c: Chip[] = []
  if (filtros.col !== DEFAULTS.col) c.push({ key: 'col', label: `Em: ${colLabel(filtros.col)}` })
  if (filtros.positivado !== DEFAULTS.positivado) {
    c.push({ key: 'positivado', label: POSITIVADO_OPTIONS.find((o) => o.value === filtros.positivado)!.label })
  }
  if (filtros.titulos) c.push({ key: 'titulos', label: 'Com títulos em aberto' })
  return c
})

async function buscar() {
  loading.value = true
  try {
    clientes.value = await buscarClientes({ ...filtros, termo: search.value, periodo: periodoMes() })
    searched.value = true
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Erro ao carregar', 'error')
  } finally {
    loading.value = false
  }
}

// Buscando por razão social, é ela que identifica a linha.
const nomeCliente = (c: ClienteRow) => (filtros.col === 'razao' ? c.razao : c.fantasia) || c.fantasia || c.razao
const telefone = (c: ClienteRow) => (c.tel1 ? `${c.ddd ? `(${c.ddd}) ` : ''}${c.tel1}` : '')
const endereco = (c: ClienteRow) => [c.endereco, c.numero].filter(Boolean).join(', ')

onMounted(buscar)
useAoVoltar(buscar)

const extratoDe = ref<number | null>(null)

async function extrato(c: ClienteRow) {
  const u = auth.usuario
  if (!u || extratoDe.value !== null) return
  extratoDe.value = c.clifor
  try {
    const doc = await call(`P_EXTWEB:EXEC("${c.codigo}","${u.codlic}")`)
    if (text(doc, 'status') !== 'Ok') {
      notify('Não foi possível gerar o extrato.', 'error')
      return
    }
    const arquivo = text(doc, 'arquivo')
    await openPdf(pdfUrl(`relatorio/li${u.codlic}/${arquivo}`))
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Não foi possível gerar o extrato.', 'error')
  } finally {
    extratoDe.value = null
  }
}

const garantias = ref(false)
const gClient = ref<ClienteRow | null>(null)
const g = reactive({ dtInicial: '', dtFinal: '', disposicao: '', resolvido: 'N' })
const gRows = ref<GarantiaRow[]>([])
const gLoading = ref(false)
const gSearched = ref(false)

function abrirGarantias(c: ClienteRow) {
  gClient.value = c
  Object.assign(g, { dtInicial: '', dtFinal: '', disposicao: '', resolvido: 'N' })
  gRows.value = []
  gSearched.value = false
  garantias.value = true
}

async function buscarGarantias() {
  if (!gClient.value) return
  const c = gClient.value
  gLoading.value = true
  try {
    const doc = await call(
      `P_GTWEB:EXEC(${c.codigo}, '${g.dtInicial}', '${g.dtFinal}', '${g.disposicao}', '${g.resolvido}')`,
    )
    gRows.value = linhas(doc, 'retorno', 'codigo').map((el) => ({
      codigo: childText(el, 'codigo'),
      produto: childText(el, 'produto'),
      nota: childText(el, 'nota'),
      disposicao: childText(el, 'disposicao'),
      defeito_in: childText(el, 'defeito_in'),
      defeito_ex: childText(el, 'defeito_ex'),
      obs: childText(el, 'obs'),
    }))
    gSearched.value = true
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Não foi possível buscar as garantias', 'error')
  } finally {
    gLoading.value = false
  }
}
</script>

<template>
  <AppShell title="Clientes" :subtitle="searched ? `${clientes.length} ${clientes.length === 1 ? 'encontrado' : 'encontrados'}` : undefined">
    <template #actions>
      <FilterButton v-if="!desktop" :count="chips.length" class="mr-1" @click="abrirFiltros" />
      <RouterLink :to="{ name: 'cliente-novo' }" class="icon-btn" aria-label="Novo cliente">
        <Icon name="user-plus" :size="22" />
      </RouterLink>
    </template>

    <div class="page">
      <div class="space-y-3">
        <SearchField v-model="search" :placeholder="placeholder" @submit="buscar" />
        <FilterChips v-if="!desktop" :items="chips" @remove="removerFiltro" @open="abrirFiltros" />
      </div>
      <PainelFiltros :open="showFiltros" title="Filtrar clientes" @close="showFiltros = false" @limpar="limparFiltros">
        <div class="space-y-5 desk:flex desk:flex-wrap desk:items-end desk:gap-4 desk:space-y-0">
          <label class="block desk:w-60">
            <span class="label">Buscar em</span>
            <SelectField v-model="draft.col" :options="COL_OPTIONS" title="Buscar em" />
          </label>
          <div>
            <span class="label">Positivação no mês</span>
            <Segmented v-model="draft.positivado" :options="POSITIVADO_OPTIONS" label="Positivação no mês" />
          </div>
          <label class="switch-row rounded-xl border border-ink-200 px-4 py-2">
            <span class="text-[15px] font-medium">Só com títulos em aberto</span>
            <input v-model="draft.titulos" type="checkbox" class="switch" />
          </label>
        </div>
        <template #footer>
          <div class="flex gap-2">
            <button class="btn btn-ghost" @click="limparFiltros">Limpar</button>
            <button class="btn btn-primary flex-1" @click="aplicarFiltros">Aplicar filtros</button>
          </div>
        </template>
      </PainelFiltros>

      <LoadingState v-if="loading && !searched" :rows="6" label="Carregando clientes…" />
      <div v-else-if="searched && clientes.length === 0" class="panel">
        <EmptyState icon="users" label="Nenhum cliente encontrado" hint="Tente outro termo ou ajuste os filtros." />
      </div>
      <ul v-else class="list desk:grade-cartoes" :class="{ 'opacity-60': loading }">
        <li
          v-for="c in visiveis"
          :key="c.clifor"
          class="pb-3"
          :class="c.titulos > 0 ? 'bg-sun-100/70 border-l-4 border-l-sun-400' : ''"
          :data-titulos="c.titulos > 0 ? '' : undefined"
        >
          <RouterLink :to="`/clientes/${c.clifor}`" class="flex items-start gap-3 px-4 pt-3.5 pb-3 transition-colors active:bg-ink-900/5">
            <div class="min-w-0 flex-1">
              <p class="text-[15px] font-semibold leading-snug line-clamp-2">{{ nomeCliente(c) }}</p>
              <p v-if="endereco(c)" class="meta truncate mt-0.5">{{ endereco(c) }}</p>
              <p class="meta truncate mt-0.5">{{ c.cidade }}{{ c.estado ? ` / ${c.estado}` : '' }}</p>
              <p v-if="telefone(c)" class="meta truncate flex items-center gap-1.5 mt-0.5 tabular-nums">
                <Icon name="phone" :size="14" /> {{ telefone(c) }}
              </p>
              <span class="mt-2 flex flex-wrap gap-1.5">
                <PositivadoChip :positivado="c.positivado > 0" />
                <span
                  v-if="c.titulos > 0"
                  class="inline-flex items-center gap-1 rounded-full bg-sun-400/25 text-sun-800 pl-1.5 pr-2.5 min-h-6 text-xs font-semibold"
                >
                  <Icon name="alert" :size="14" :stroke="2.2" /> {{ c.titulos }} {{ c.titulos === 1 ? 'título em aberto' : 'títulos em aberto' }}
                </span>
              </span>
            </div>
            <Icon name="chevron-right" class="mt-0.5 text-ink-400" />
          </RouterLink>
          <div class="flex flex-wrap gap-2 px-4">
            <RouterLink :to="{ path: `/titulos/${c.codigo}`, query: { fantasia: c.fantasia } }" class="btn btn-tonal btn-sm flex-1 min-w-fit px-1.5 gap-1.5 max-[359px]:[&>svg]:hidden" :aria-label="`Títulos de ${nomeCliente(c)}`">
              <Icon name="receipt" :size="16" /> Títulos
            </RouterLink>
            <button
              type="button"
              class="btn btn-tonal btn-sm flex-1 min-w-fit px-1.5 gap-1.5 max-[359px]:[&>svg]:hidden"
              :disabled="extratoDe !== null && extratoDe !== c.clifor"
              :aria-busy="extratoDe === c.clifor"
              :aria-label="`Extrato de ${nomeCliente(c)}`"
              @click="extrato(c)"
            >
              <Icon name="file" :size="16" /> Extrato
            </button>
            <button type="button" class="btn btn-tonal btn-sm flex-1 min-w-fit px-1.5 gap-1.5 max-[359px]:[&>svg]:hidden" :aria-label="`Garantias de ${nomeCliente(c)}`" @click="abrirGarantias(c)">
              <Icon name="shield" :size="16" /> Garantias
            </button>
          </div>
        </li>
      </ul>
      <div v-if="temMais" ref="sentinela" class="h-px" aria-hidden="true" />
    </div>

    <Sheet :open="garantias" title="Garantias" :subtitle="gClient?.fantasia" size="tall" @close="garantias = false">
      <div class="grid grid-cols-2 gap-3">
        <label class="block">
          <span class="label">De</span>
          <input v-model="g.dtInicial" type="date" class="input input-datetime" @click="abrirSeletor" />
        </label>
        <label class="block">
          <span class="label">Até</span>
          <input v-model="g.dtFinal" type="date" class="input input-datetime" :min="g.dtInicial || undefined" @click="abrirSeletor" />
        </label>
        <label class="block">
          <span class="label">Disposição</span>
          <input v-model="g.disposicao" type="text" class="input" />
        </label>
        <div>
          <span class="label">Resolvido</span>
          <Segmented v-model="g.resolvido" :options="[{ value: 'N', label: 'Não' }, { value: 'S', label: 'Sim' }]" label="Resolvido" />
        </div>
      </div>
      <button type="button" class="btn btn-primary w-full mt-4" :aria-busy="gLoading" :disabled="gLoading" @click="buscarGarantias">
        {{ gLoading ? 'Buscando…' : 'Buscar garantias' }}
      </button>

      <LoadingState v-if="gLoading" />
      <EmptyState v-else-if="gSearched && gRows.length === 0" icon="shield" label="Nenhuma garantia para os filtros" />
      <p v-else-if="gRows.length" class="mt-5 text-sm font-semibold">{{ gRows.length }} {{ gRows.length === 1 ? 'garantia' : 'garantias' }}</p>
      <ul v-if="!gLoading && gRows.length" class="mt-3 space-y-3">
        <li v-for="(r, i) in gRows" :key="i" class="rounded-xl border border-ink-200 p-4">
          <div class="flex items-start justify-between gap-3">
            <p class="text-[15px] font-semibold">{{ r.produto }}</p>
            <span class="meta tabular-nums shrink-0">#{{ r.codigo }}</span>
          </div>
          <dl class="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
            <div><dt class="meta">Nota</dt><dd>{{ r.nota || '—' }}</dd></div>
            <div><dt class="meta">Disposição</dt><dd>{{ r.disposicao || '—' }}</dd></div>
            <div><dt class="meta">Defeito procedente</dt><dd>{{ r.defeito_in || '—' }}</dd></div>
            <div><dt class="meta">Defeito improcedente</dt><dd>{{ r.defeito_ex || '—' }}</dd></div>
            <div v-if="r.obs" class="col-span-2"><dt class="meta">Observação</dt><dd>{{ r.obs }}</dd></div>
          </dl>
        </li>
      </ul>
    </Sheet>
  </AppShell>
</template>
