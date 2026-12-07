<script setup lang="ts">
import { computed, onMounted, reactive, ref } from 'vue'
import AppShell from '../components/AppShell.vue'
import EmptyState from '../components/EmptyState.vue'
import FieldError from '../components/FieldError.vue'
import LoadingState from '../components/LoadingState.vue'
import FilterButton from '../components/FilterButton.vue'
import FilterChips, { type Chip } from '../components/FilterChips.vue'
import Icon from '../components/Icon.vue'
import SelectField from '../components/SelectField.vue'
import PeriodField from '../components/PeriodField.vue'
import SearchField from '../components/SearchField.vue'
import Segmented from '../components/Segmented.vue'
import Sheet from '../components/Sheet.vue'
import PainelFiltros from '../components/desktop/PainelFiltros.vue'
import { query } from '../db/connection'
import { mudadata } from '../lib/format'
import { formatPeriodo, hojeISO, PRESETS_AGENDA, restoDaSemana } from '../lib/periodo'
import { abrirSeletor } from '../lib/picker'
import {
  avisosCliente,
  checkIn,
  incluirVisita,
  listarCompromissos,
  listarMotivos,
  situacaoVisita,
  temTitulos,
  type AgendaItem,
  type Motivo,
} from '../services/agenda'
import { useConfirm } from '../composables/useConfirm'
import { useToast } from '../composables/useToast'
import { useFilters } from '../composables/useFilters'
import { useDesktop } from '../composables/useDesktop'

interface ClienteRow {
  codigo: number
  fantasia: string
}

const [INICIO, FIM] = restoDaSemana()
const DEFAULTS = { dtInicial: INICIO, dtFinal: FIM, clifor: null as number | null, clienteNome: '' }
// No desktop os filtros ficam numa barra na página (PainelFiltros), sem o botão Filtros.
const desktop = useDesktop()
const { filtros, draft, show: showFiltros, abrir: abrirFiltros, aplicar: aplicarFiltros, limpar: limparFiltros } =
  useFilters(DEFAULTS, () => buscar())

const lista = ref<AgendaItem[]>([])
const loading = ref(false)
const searched = ref(false)
const motivos = ref<Motivo[]>([])
const { notify } = useToast()
const { avisar } = useConfirm()

const chips = computed<Chip[]>(() => {
  const c: Chip[] = [{ key: 'periodo', label: formatPeriodo(filtros.dtInicial, filtros.dtFinal), removable: false }]
  if (filtros.clifor) c.push({ key: 'cliente', label: filtros.clienteNome })
  return c
})
const activeCount = computed(() =>
  (filtros.clifor ? 1 : 0) + (filtros.dtInicial !== DEFAULTS.dtInicial || filtros.dtFinal !== DEFAULTS.dtFinal ? 1 : 0),
)

function removerFiltro(key: string) {
  if (key === 'cliente') {
    filtros.clifor = null
    filtros.clienteNome = ''
    buscar()
  }
}

onMounted(async () => {
  motivos.value = await listarMotivos()
  await buscar()
})

async function buscar() {
  loading.value = true
  try {
    lista.value = await listarCompromissos(filtros.dtInicial, filtros.dtFinal, filtros.clifor ?? undefined)
    searched.value = true
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Erro ao carregar', 'error')
  } finally {
    loading.value = false
  }
}

const weekday = new Intl.DateTimeFormat('pt-BR', { weekday: 'long' })

function dayLabel(iso: string): string {
  if (iso === hojeISO()) return 'Hoje'
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  const w = weekday.format(new Date(y, m - 1, d))
  return `${w.charAt(0).toUpperCase()}${w.slice(1)}, ${mudadata(iso)}`
}

const grupos = computed(() => {
  const out: { data: string; itens: { item: AgendaItem; i: number }[] }[] = []
  lista.value.forEach((item, i) => {
    const key = item.data_agenda.slice(0, 10)
    const last = out[out.length - 1]
    if (last && last.data === key) last.itens.push({ item, i })
    else out.push({ data: key, itens: [{ item, i }] })
  })
  return out
})

const STATUS = {
  agendada: { label: 'Agendado', icon: 'clock', cls: 'bg-info-100 text-info-800', linha: '' },
  visitada: { label: 'Visitado', icon: 'check', cls: 'bg-success-50 text-success-800', linha: 'bg-success-50/60' },
  'nao-visitada': { label: 'Não visitado', icon: 'x', cls: 'bg-danger-100 text-danger-700', linha: 'bg-danger-100/50' },
}
const status = (item: AgendaItem) => STATUS[situacaoVisita(item)]

const atd = ref(false)
const atdItem = ref<AgendaItem | null>(null)
const atdForm = reactive({ atendido: 'S', codmotivo: '', motivo: '' })
const atdTitulos = ref(false)
const atdSaving = ref(false)
const atdErro = ref('')

async function abrirAtendimento(item: AgendaItem) {
  atdItem.value = item
  atdForm.atendido = item.atendido === 'N' ? 'N' : 'S'
  atdForm.codmotivo = item.codmotivo || ''
  atdForm.motivo = item.motivo || ''
  atdTitulos.value = false
  atdErro.value = ''
  atd.value = true
  atdTitulos.value = await temTitulos(item.clifor)
}

async function confirmarAtendimento() {
  if (!atdItem.value) return
  if (!atdForm.codmotivo) {
    atdErro.value = 'Escolha o motivo do resultado.'
    return
  }
  atdSaving.value = true
  try {
    await checkIn(atdItem.value, {
      atendido: atdForm.atendido,
      codmotivo: atdForm.codmotivo,
      motivo: atdForm.motivo,
    })
    atd.value = false
    notify('Atendimento registrado', 'success')
    await buscar()
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Erro ao salvar atendimento', 'error')
  } finally {
    atdSaving.value = false
  }
}

const visita = ref(false)
const visitaSaving = ref(false)
const visitaErro = ref('')
const nvForm = reactive({ clifor: 0, clienteNome: '', data: '', hora: '', dias: 0 })

function abrirVisita() {
  Object.assign(nvForm, { clifor: 0, clienteNome: '', data: hojeISO(), hora: '', dias: 0 })
  visitaErro.value = ''
  visita.value = true
}

async function salvarVisita() {
  if (!nvForm.clifor) {
    visitaErro.value = 'Escolha o cliente da visita.'
    return
  }
  visitaSaving.value = true
  try {
    await incluirVisita({ clifor: nvForm.clifor, data: nvForm.data, hora: nvForm.hora, dias: nvForm.dias })
    visita.value = false
    notify('Visita incluída', 'success')
    await buscar()
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Erro ao salvar visita', 'error')
  } finally {
    visitaSaving.value = false
  }
}

const picker = ref(false)
const pickerTarget = ref<'filtro' | 'visita'>('filtro')
const pickerBusca = ref('')
const clientes = ref<ClienteRow[]>([])

async function abrirPicker(target: 'filtro' | 'visita') {
  pickerTarget.value = target
  pickerBusca.value = ''
  picker.value = true
  await buscarClientes()
}

async function buscarClientes() {
  const term = pickerBusca.value.trim()
  const base = 'SELECT codigo, fantasia FROM clifor'
  if (term) {
    clientes.value = await query<ClienteRow>(
      `${base} WHERE fantasia LIKE ? OR codigo LIKE ? ORDER BY fantasia LIMIT 50`,
      [`%${term}%`, `%${term}%`],
    )
  } else {
    clientes.value = await query<ClienteRow>(`${base} ORDER BY fantasia LIMIT 50`)
  }
}

async function escolherCliente(c: ClienteRow) {
  picker.value = false
  if (pickerTarget.value === 'filtro') {
    draft.clifor = c.codigo
    draft.clienteNome = c.fantasia
    return
  }
  nvForm.clifor = c.codigo
  nvForm.clienteNome = c.fantasia
  visitaErro.value = ''
  const avisos = await avisosCliente(c.codigo)
  if (avisos.length) await avisar({ title: c.fantasia, message: avisos.join('\n\n') })
}

const PERIODOS = [
  { value: 0, label: 'Não repetir' },
  { value: 7, label: 'Semanal (7 dias)' },
  { value: 15, label: 'Quinzenal (15 dias)' },
  { value: 20, label: 'A cada 20 dias' },
  { value: 21, label: 'A cada 21 dias' },
  { value: 31, label: 'Mensal (31 dias)' },
]
</script>

<template>
  <AppShell title="Agenda de visitas">
    <template #actions>
      <FilterButton v-if="!desktop" :count="activeCount" class="mr-1" @click="abrirFiltros" />
    </template>

    <div class="page">
      <button class="btn btn-primary w-full desk:w-auto" @click="abrirVisita">
        <Icon name="plus" :size="18" /> Incluir visita
      </button>
      <FilterChips v-if="!desktop" :items="chips" @remove="removerFiltro" @open="abrirFiltros" />
      <PainelFiltros :open="showFiltros" title="Filtrar agenda" @close="showFiltros = false" @limpar="limparFiltros">
        <div class="space-y-5 desk:flex desk:flex-wrap desk:items-end desk:gap-4 desk:space-y-0">
          <PeriodField v-model:ini="draft.dtInicial" v-model:fim="draft.dtFinal" :presets="PRESETS_AGENDA" />
          <div>
            <span class="label">Cliente</span>
            <div class="flex gap-2">
              <button type="button" class="input text-left flex items-center justify-between gap-2" @click="abrirPicker('filtro')">
                <span class="truncate" :class="draft.clienteNome ? '' : 'text-ink-400'">{{ draft.clienteNome || 'Todos os clientes' }}</span>
                <Icon name="chevron-down" class="text-ink-500" />
              </button>
              <button
                v-if="draft.clifor"
                type="button"
                class="icon-btn h-12 w-12 border border-field rounded-[10px]"
                aria-label="Remover cliente do filtro"
                @click="draft.clifor = null; draft.clienteNome = ''"
              >
                <Icon name="x" />
              </button>
            </div>
          </div>
        </div>
        <template #footer>
          <div class="flex gap-2">
            <button class="btn btn-ghost" @click="limparFiltros">Limpar</button>
            <button class="btn btn-primary flex-1" @click="aplicarFiltros">Aplicar filtros</button>
          </div>
        </template>
      </PainelFiltros>

      <LoadingState v-if="loading && !searched" :rows="5" label="Carregando agenda…" />
      <div v-else-if="searched && lista.length === 0" class="panel">
        <EmptyState icon="calendar" label="Nenhum compromisso no período" hint="Inclua uma visita ou escolha outro período." />
      </div>
      <div v-else class="space-y-4" :class="{ 'opacity-60': loading }">
        <section v-for="g in grupos" :key="g.data">
          <h2 class="text-sm font-semibold text-ink-700 px-1 mb-2">{{ dayLabel(g.data) }}</h2>
          <ul class="list desk:grade-cartoes">
            <li v-for="{ item, i } in g.itens" :key="`${item.origem}-${item.idagenda ?? item.clifor}-${item.data_agenda}-${i}`">
              <button class="list-row flex items-start gap-3" :class="status(item).linha" @click="abrirAtendimento(item)">
                <span class="w-12 shrink-0 pt-0.5 text-[15px] font-semibold tabular-nums" :class="item.hora ? 'text-ink-900' : 'font-normal text-ink-400'">
                  <template v-if="item.hora">{{ item.hora }}</template><template v-else><span aria-hidden="true">--:--</span><span class="sr-only">Sem horário</span></template>
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block text-[15px] font-medium leading-snug line-clamp-2">{{ item.fantasia }}</span>
                  <span v-if="item.endereco || item.cidade" class="meta flex items-start gap-1 mt-0.5">
                    <Icon name="pin" :size="14" class="mt-0.5" />
                    <span class="line-clamp-2">{{ [item.endereco, item.cidade].filter(Boolean).join(', ') }}</span>
                  </span>
                  <span class="mt-2 inline-flex items-center gap-1 rounded-full pl-1.5 pr-2.5 min-h-6 text-xs font-semibold" :class="status(item).cls">
                    <Icon :name="status(item).icon" :size="14" :stroke="2.2" /> {{ status(item).label }}
                  </span>
                </span>
                <Icon name="chevron-right" class="mt-0.5 text-ink-400" />
              </button>
            </li>
          </ul>
        </section>
      </div>
    </div>

    <Sheet :open="atd" title="Registrar atendimento" :subtitle="atdItem?.fantasia" @close="atd = false">
      <div class="space-y-4">
        <p v-if="atdTitulos" class="alert alert-warn" role="status">
          <Icon name="alert" class="mt-px" />
          Este cliente tem títulos em aberto.
        </p>
        <div>
          <span class="label">Resultado</span>
          <Segmented
            v-model="atdForm.atendido"
            :options="[{ value: 'S', label: 'Visitado' }, { value: 'N', label: 'Não visitado' }]"
            label="Resultado da visita"
          />
        </div>
        <label class="block">
          <span class="label required">Motivo</span>
          <SelectField v-model="atdForm.codmotivo" :options="motivos.map((m) => ({ value: m.codigo, label: m.descricao }))" title="Selecionar motivo" placeholder="Selecione" empty="Nenhum motivo disponível" :aria-invalid="!!atdErro" aria-describedby="atd-erro" @change="atdErro = ''" />
          <FieldError id="atd-erro" :msg="atdErro" />
        </label>
        <label class="block">
          <span class="label">Complemento</span>
          <textarea v-model="atdForm.motivo" class="input" rows="3" placeholder="Opcional" />
        </label>
      </div>
      <template #footer>
        <button class="btn btn-primary w-full" :disabled="atdSaving" :aria-busy="atdSaving" @click="confirmarAtendimento">
          {{ atdSaving ? 'Salvando…' : 'Registrar atendimento' }}
        </button>
      </template>
    </Sheet>

    <Sheet :open="visita" title="Incluir visita" @close="visita = false">
      <div class="space-y-4">
        <div>
          <span class="label">Cliente</span>
          <button type="button" class="input text-left flex items-center justify-between gap-2" aria-haspopup="dialog" :aria-invalid="!!visitaErro" aria-describedby="visita-erro" @click="abrirPicker('visita')">
            <span class="truncate" :class="nvForm.clienteNome ? '' : 'text-ink-400'">{{ nvForm.clienteNome || 'Selecionar cliente' }}</span>
            <Icon name="chevron-down" class="text-ink-500" />
          </button>
          <FieldError id="visita-erro" :msg="visitaErro" />
        </div>
        <div class="grid grid-cols-2 gap-3">
          <label class="block">
            <span class="label">Data</span>
            <input v-model="nvForm.data" type="date" class="input input-datetime" @click="abrirSeletor" />
          </label>
          <label class="block">
            <span class="label">Hora</span>
            <input v-model="nvForm.hora" type="time" class="input input-datetime" @click="abrirSeletor" />
          </label>
        </div>
        <label class="block">
          <span class="label">Repetir</span>
          <SelectField v-model="nvForm.dias" :options="PERIODOS" title="Repetir visita" />
        </label>
      </div>
      <template #footer>
        <button class="btn btn-primary w-full" :disabled="visitaSaving" :aria-busy="visitaSaving" @click="salvarVisita">{{ visitaSaving ? 'Incluindo…' : 'Incluir visita' }}</button>
      </template>
    </Sheet>

    <Sheet :open="picker" title="Selecionar cliente" size="tall" @close="picker = false">
      <div class="sticky top-0 bg-surface pb-3 -mx-1 px-1 z-10">
        <SearchField v-model="pickerBusca" placeholder="Nome ou código" @submit="buscarClientes" />
      </div>
      <EmptyState v-if="clientes.length === 0" icon="users" label="Nenhum cliente encontrado" />
      <ul v-else class="divide-y divide-ink-100 -mx-5">
        <li v-for="c in clientes" :key="c.codigo">
          <button class="list-row px-5" @click="escolherCliente(c)">
            <span class="block text-[15px] font-medium">{{ c.fantasia }}</span>
            <span class="meta tabular-nums">Cód. {{ c.codigo }}</span>
          </button>
        </li>
      </ul>
    </Sheet>
  </AppShell>
</template>
