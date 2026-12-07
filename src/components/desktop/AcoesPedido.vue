<script setup lang="ts">
import { computed } from 'vue'
import Icon from '../Icon.vue'

export interface AcaoPedido {
  label: string
  icon: string
  fn: () => unknown
  /** Por que a ação não se aplica ao pedido agora; null quando se aplica. */
  motivo: string | null
  danger?: boolean
}

// No desktop as ações do pedido ficam à vista, numa barra, em vez da folha "Mais ações".
const props = defineProps<{ acoes: AcaoPedido[]; ocupado: boolean }>()
const emit = defineEmits<{ (e: 'executar', fn: () => unknown): void }>()

const comuns = computed(() => props.acoes.filter((a) => !a.danger))
const exclusao = computed(() => props.acoes.filter((a) => a.danger))
</script>

<template>
  <div role="toolbar" aria-label="Ações do pedido" class="flex flex-wrap items-center gap-2">
    <button
      v-for="a in comuns"
      :key="a.label"
      type="button"
      class="btn btn-tonal btn-sm"
      :disabled="ocupado || !!a.motivo"
      :title="a.motivo ?? undefined"
      @click="emit('executar', a.fn)"
    >
      <Icon :name="a.icon" :size="16" /> {{ a.label }}
    </button>
    <div v-if="exclusao.length" class="ml-auto flex flex-wrap gap-2">
      <button
        v-for="a in exclusao"
        :key="a.label"
        type="button"
        class="btn btn-ghost btn-sm text-danger-700"
        :disabled="ocupado || !!a.motivo"
        :title="a.motivo ?? undefined"
        @click="emit('executar', a.fn)"
      >
        <Icon :name="a.icon" :size="16" /> {{ a.label }}
      </button>
    </div>
  </div>
</template>
