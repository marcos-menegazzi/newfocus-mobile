<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import Icon from '../Icon.vue'

export interface AcaoPedido {
  label: string
  icon: string
  fn: () => unknown
  /** Por que a ação não se aplica ao pedido agora; null quando se aplica. */
  motivo: string | null
  danger?: boolean
}

// No desktop as ações do pedido ficam à vista, numa barra de uma linha só, em vez da folha
// "Mais ações". Na barra ficam as que se aplicam agora, quantas couberem; o menu "Mais ações"
// guarda as que não couberam, as que não se aplicam (com o motivo) e as de exclusão.
const props = defineProps<{ acoes: AcaoPedido[]; ocupado: boolean }>()
const emit = defineEmits<{ (e: 'executar', fn: () => unknown): void }>()

const disponiveis = computed(() => props.acoes.filter((a) => !a.danger && !a.motivo))
const indisponiveis = computed(() => props.acoes.filter((a) => !a.danger && a.motivo))
const exclusao = computed(() => props.acoes.filter((a) => a.danger))

// Quantas ações disponíveis cabem na barra. Sem medida (antes do layout, ou sem
// ResizeObserver), todas.
const cabem = ref(Number.POSITIVE_INFINITY)
const naBarra = computed(() => disponiveis.value.slice(0, cabem.value))
const sobra = computed(() => disponiveis.value.slice(cabem.value))
const temMenu = computed(() => sobra.value.length + indisponiveis.value.length + exclusao.value.length > 0)

const barra = ref<HTMLElement>()
const medidor = ref<HTMLElement>()
const GAP = 8

function medir() {
  const area = barra.value
  const regua = medidor.value
  if (!area || !regua) return
  const larguras = [...regua.querySelectorAll<HTMLElement>('[data-acao]')].map((el) => el.offsetWidth)
  const mais = regua.querySelector<HTMLElement>('[data-mais]')?.offsetWidth ?? 0
  const total = area.clientWidth
  if (!total) return
  const soma = (n: number) => larguras.slice(0, n).reduce((s, w) => s + w, 0) + GAP * Math.max(0, n - 1)
  const fixoNoMenu = indisponiveis.value.length + exclusao.value.length > 0
  if (!fixoNoMenu && soma(larguras.length) <= total) {
    cabem.value = larguras.length
    return
  }
  const livre = total - mais - GAP
  let n = 0
  while (n < larguras.length && soma(n + 1) <= livre) n++
  cabem.value = n
}

let observador: ResizeObserver | null = null
onMounted(() => {
  if (typeof ResizeObserver === 'undefined') return
  observador = new ResizeObserver(() => medir())
  if (barra.value) observador.observe(barra.value)
  medir()
})
onBeforeUnmount(() => observador?.disconnect())
// Os rótulos mudam com o pedido (Emitir NF-e vira Ver DANFE): mede de novo.
watch(() => props.acoes.map((a) => `${a.label}|${a.motivo ?? ''}`).join(), () => nextTick(medir))

// --- Menu "Mais ações" ---
const aberto = ref(false)
const gatilho = ref<HTMLButtonElement>()
const menu = ref<HTMLElement>()
// Item do menu: foco por dentro, porque o menu corta o que passa da borda.
const ITEM = 'flex w-full items-start gap-3 px-4 py-2.5 text-left text-sm transition-colors hover:bg-ink-50 focus-visible:bg-ink-50 focus-visible:-outline-offset-2 disabled:cursor-not-allowed disabled:hover:bg-transparent'
const idMenu = `acoes-pedido-${Math.random().toString(36).slice(2, 8)}`

const itensMenu = () => [...(menu.value?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled)') ?? [])]

async function abrir(foco: 'primeiro' | 'ultimo' = 'primeiro') {
  aberto.value = true
  await nextTick()
  const itens = itensMenu()
  ;(foco === 'primeiro' ? itens[0] : itens[itens.length - 1])?.focus()
}

function fechar(devolverFoco = true) {
  if (!aberto.value) return
  aberto.value = false
  if (devolverFoco) gatilho.value?.focus()
}

function alternar() {
  if (aberto.value) fechar()
  else void abrir()
}

function teclaGatilho(e: KeyboardEvent) {
  if (e.key === 'ArrowDown') { e.preventDefault(); void abrir('primeiro') }
  else if (e.key === 'ArrowUp') { e.preventDefault(); void abrir('ultimo') }
}

function teclaMenu(e: KeyboardEvent) {
  const itens = itensMenu()
  const i = itens.indexOf(document.activeElement as HTMLButtonElement)
  const ir = (n: number) => { e.preventDefault(); itens[(n + itens.length) % itens.length]?.focus() }
  if (e.key === 'ArrowDown') ir(i + 1)
  else if (e.key === 'ArrowUp') ir(i - 1)
  else if (e.key === 'Home') ir(0)
  else if (e.key === 'End') ir(itens.length - 1)
  else if (e.key === 'Escape') { e.preventDefault(); fechar() }
  else if (e.key === 'Tab') fechar(false)
}

function foraDoMenu(e: PointerEvent) {
  const alvo = e.target as Node
  if (menu.value?.contains(alvo) || gatilho.value?.contains(alvo)) return
  fechar(false)
}
watch(aberto, (sim) => {
  if (sim) document.addEventListener('pointerdown', foraDoMenu)
  else document.removeEventListener('pointerdown', foraDoMenu)
})
onBeforeUnmount(() => document.removeEventListener('pointerdown', foraDoMenu))

function executar(a: AcaoPedido) {
  if (props.ocupado || a.motivo) return
  fechar(false)
  emit('executar', a.fn)
}
</script>

<template>
  <div role="toolbar" aria-label="Ações do pedido" class="relative flex items-center gap-2">
    <div ref="barra" class="flex min-w-0 flex-1 items-center gap-2 overflow-hidden">
      <button
        v-for="a in naBarra"
        :key="a.label"
        type="button"
        class="btn btn-tonal btn-sm shrink-0"
        :disabled="ocupado"
        @click="executar(a)"
      >
        <Icon :name="a.icon" :size="16" /> {{ a.label }}
      </button>
    </div>

    <div v-if="temMenu" class="relative shrink-0">
      <button
        ref="gatilho"
        type="button"
        class="btn btn-secondary btn-sm"
        aria-haspopup="menu"
        :aria-expanded="aberto"
        :aria-controls="aberto ? idMenu : undefined"
        @click="alternar"
        @keydown="teclaGatilho"
      >
        <Icon name="more" :size="16" /> Mais ações
      </button>

      <div
        v-if="aberto"
        :id="idMenu"
        ref="menu"
        role="menu"
        aria-label="Mais ações do pedido"
        class="absolute right-0 top-full z-30 mt-1.5 w-80 overflow-hidden rounded-xl border border-ink-200 bg-surface py-1.5 shadow-pop"
        style="animation: surgir 120ms var(--ease-enter)"
        @keydown="teclaMenu"
      >
        <button
          v-for="a in sobra"
          :key="a.label"
          type="button"
          role="menuitem"
          :class="[ITEM, 'text-ink-900']"
          :disabled="ocupado"
          @click="executar(a)"
        >
          <Icon :name="a.icon" :size="18" class="mt-px text-ink-500" />
          <span>{{ a.label }}</span>
        </button>

        <template v-if="indisponiveis.length">
          <p v-if="sobra.length" role="separator" class="my-1.5 border-t border-ink-100" />
          <p class="px-4 pt-1 pb-0.5 text-xs font-medium text-ink-500" aria-hidden="true">Indisponíveis agora</p>
          <button
            v-for="a in indisponiveis"
            :key="a.label"
            type="button"
            role="menuitem"
            :class="[ITEM, 'text-ink-900']"
            disabled
            :title="a.motivo ?? undefined"
          >
            <Icon :name="a.icon" :size="18" class="mt-px text-ink-300" />
            <span class="min-w-0">
              <span class="block text-ink-500">{{ a.label }}</span>
              <span class="block text-[13px] leading-snug text-ink-500">{{ a.motivo }}</span>
            </span>
          </button>
        </template>

        <template v-if="exclusao.length">
          <p v-if="sobra.length || indisponiveis.length" role="separator" class="my-1.5 border-t border-ink-100" />
          <button
            v-for="a in exclusao"
            :key="a.label"
            type="button"
            role="menuitem"
            :class="[ITEM, 'text-danger-700']"
            :disabled="ocupado || !!a.motivo"
            :title="a.motivo ?? undefined"
            @click="executar(a)"
          >
            <Icon :name="a.icon" :size="18" class="mt-px" />
            <span class="min-w-0">
              <span class="block">{{ a.label }}</span>
              <span v-if="a.motivo" class="block text-[13px] leading-snug text-ink-500">{{ a.motivo }}</span>
            </span>
          </button>
        </template>
      </div>
    </div>

    <!-- Régua: as mesmas ações, invisíveis, só para medir quantas cabem na barra. Fica dentro de
         uma caixa que corta o excesso, para não alargar a página. -->
    <div aria-hidden="true" inert class="pointer-events-none invisible absolute inset-0 overflow-hidden">
      <div ref="medidor" class="flex w-max gap-2 whitespace-nowrap">
        <span v-for="a in disponiveis" :key="a.label" data-acao class="btn btn-tonal btn-sm">
          <Icon :name="a.icon" :size="16" /> {{ a.label }}
        </span>
        <span data-mais class="btn btn-secondary btn-sm"><Icon name="more" :size="16" /> Mais ações</span>
      </div>
    </div>
  </div>
</template>

