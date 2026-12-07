<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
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
import PainelFiltros from '../components/desktop/PainelFiltros.vue'
import { query } from '../db/connection'
import { formatNumero } from '../lib/format'
import { periodoMes } from '../lib/periodo'
import { buscarProdutos, type ProdutoRow } from '../services/produtos'
import { useAuthStore } from '../stores/auth'
import { useToast } from '../composables/useToast'
import { useAoVoltar } from '../composables/useAoVoltar'
import { useFilters } from '../composables/useFilters'
import { useDesktop } from '../composables/useDesktop'

const COL_OPTIONS = [
  { value: 'descred', label: 'Descrição reduzida' },
  { value: 'descricao', label: 'Descrição' },
  { value: 'codigo', label: 'Código' },
]

const POSITIVADO_OPTIONS = [
  { value: 'todos', label: 'Todos' },
  { value: 'positivados', label: 'Positivados' },
  { value: 'nao', label: 'Não positivados' },
]

const LIMITS = [10, 20, 30, 40, 50, 100]

interface EmpresaRow {
  empresa: number
  fantasia: string
}

const auth = useAuthStore()
const { notify } = useToast()

const DEFAULTS = { col: 'descred', positivado: 'todos', empresa: '', limit: 10 }
// No desktop os filtros ficam numa barra na página (PainelFiltros), sem o botão Filtros.
const desktop = useDesktop()
const { filtros, draft, show: showFiltros, abrir: abrirFiltros, aplicar: aplicarFiltros, limpar: limparFiltros, remover: removerFiltro } =
  useFilters(DEFAULTS, () => resetAndBuscar())

const search = ref('')
const page = ref(0)

const empresas = ref<EmpresaRow[]>([])
const produtos = ref<ProdutoRow[]>([])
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
  if (filtros.empresa) {
    const e = empresas.value.find((x) => String(x.empresa) === filtros.empresa)
    c.push({ key: 'empresa', label: e?.fantasia ?? `Empresa ${filtros.empresa}` })
  }
  if (filtros.limit !== DEFAULTS.limit) c.push({ key: 'limit', label: `${filtros.limit} por página` })
  return c
})

async function buscar() {
  loading.value = true
  try {
    produtos.value = await buscarProdutos({
      col: filtros.col,
      termo: search.value,
      positivado: filtros.positivado,
      empresa: filtros.empresa,
      soComEstoque: auth.usuario?.estoque === 'S',
      periodo: periodoMes(),
      limit: filtros.limit,
      offset: page.value * filtros.limit,
    })
    searched.value = true
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Erro ao carregar', 'error')
  } finally {
    loading.value = false
  }
}

async function loadEmpresas() {
  empresas.value = await query<EmpresaRow>('SELECT * FROM empresas')
}

function resetAndBuscar() {
  page.value = 0
  buscar()
}

async function irPara(p: number) {
  if (p < 0) return
  page.value = p
  await buscar()
  // A página nova começa a ser lida do topo.
  window.scrollTo({ top: 0 })
}

onMounted(() => {
  loadEmpresas()
  buscar()
})
useAoVoltar(buscar)
</script>

<template>
  <AppShell title="Produtos">
    <template #actions>
      <FilterButton v-if="!desktop" :count="chips.length" class="mr-1" @click="abrirFiltros" />
    </template>

    <div class="page">
      <div class="space-y-3">
        <SearchField v-model="search" :placeholder="placeholder" @submit="resetAndBuscar" />
        <FilterChips v-if="!desktop" :items="chips" @remove="removerFiltro" @open="abrirFiltros" />
      </div>
      <PainelFiltros :open="showFiltros" title="Filtrar produtos" @close="showFiltros = false" @limpar="limparFiltros">
        <div class="space-y-5 desk:flex desk:flex-wrap desk:items-end desk:gap-4 desk:space-y-0">
          <label class="block desk:w-60">
            <span class="label">Buscar em</span>
            <SelectField v-model="draft.col" :options="COL_OPTIONS" title="Buscar em" />
          </label>
          <div>
            <span class="label">Positivação no mês</span>
            <Segmented v-model="draft.positivado" :options="POSITIVADO_OPTIONS" label="Positivação no mês" />
          </div>
          <label class="block desk:w-60">
            <span class="label">Empresa</span>
            <SelectField v-model="draft.empresa" :options="[{ value: '', label: 'Todas as empresas' }, ...empresas.map((e) => ({ value: String(e.empresa), label: e.fantasia }))]" title="Selecionar empresa" />
          </label>
          <label class="block desk:w-60">
            <span class="label">Itens por página</span>
            <SelectField v-model="draft.limit" :options="LIMITS.map((l) => ({ value: l, label: String(l) }))" title="Itens por página" />
          </label>
        </div>
        <template #footer>
          <div class="flex gap-2">
            <button class="btn btn-ghost" @click="limparFiltros">Limpar</button>
            <button class="btn btn-primary flex-1" @click="aplicarFiltros">Aplicar filtros</button>
          </div>
        </template>
      </PainelFiltros>

      <LoadingState v-if="loading && !searched" :rows="6" label="Carregando produtos…" />
      <div v-else-if="searched && produtos.length === 0" class="panel">
        <EmptyState icon="package" label="Nenhum produto encontrado" hint="Tente outro termo ou ajuste os filtros." />
      </div>
      <ul v-else class="list desk:grade-cartoes" :class="{ 'opacity-60': loading }">
        <li v-for="p in produtos" :key="p.codigo">
          <RouterLink :to="{ name: 'produto', params: { codigo: p.codigo } }" class="list-row flex items-center gap-3">
            <div class="min-w-0 flex-1">
              <p class="text-[15px] font-medium leading-snug line-clamp-2">{{ p.descvis }}</p>
              <p class="meta mt-1 tabular-nums">Cód. {{ p.codigo }}</p>
              <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1.5">
                <PositivadoChip :positivado="p.positivado > 0" />
                <span v-if="!p.estoque" class="text-[13px] font-medium text-danger-700">Sem estoque</span>
                <span v-else class="text-[13px] tabular-nums" :class="p.estoque < 0 ? 'font-medium text-danger-700' : 'text-ink-700'">Estoque {{ formatNumero(p.estoque) }}</span>
              </div>
            </div>
            <p class="shrink-0 text-right tabular-nums">
              <span class="block text-xs text-ink-500">Comprado</span>
              <span class="figure mt-1 block text-[20px]">{{ formatNumero(p.comprado) }}</span>
            </p>
            <Icon name="chevron-right" class="text-ink-400" />
          </RouterLink>
        </li>
      </ul>

      <nav v-if="searched && (page > 0 || produtos.length >= filtros.limit)" class="flex items-center justify-between gap-3" aria-label="Paginação">
        <button class="btn btn-secondary btn-sm" :disabled="loading || page === 0" @click="irPara(page - 1)">
          <Icon name="back" :size="16" /> Anterior
        </button>
        <span class="meta tabular-nums">Página {{ page + 1 }}</span>
        <button class="btn btn-secondary btn-sm" :disabled="loading || produtos.length < filtros.limit" @click="irPara(page + 1)">
          Próxima <Icon name="chevron-right" :size="16" />
        </button>
      </nav>
    </div>
  </AppShell>
</template>
