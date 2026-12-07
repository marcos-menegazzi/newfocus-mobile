<script setup lang="ts">
import Icon from '../Icon.vue'
import Sheet from '../Sheet.vue'
import { useDesktop } from '../../composables/useDesktop'

// Filtros de uma lista. No celular, a mesma folha de sempre (com rascunho e "Aplicar").
// No desktop, uma barra na própria página, sempre à vista: cada filtro vale assim que muda
// (useFilters), então o rodapé com "Aplicar" não aparece; só "Limpar filtros".
defineProps<{ open: boolean; title: string }>()
const emit = defineEmits<{ (e: 'close'): void; (e: 'limpar'): void }>()
const desktop = useDesktop()
</script>

<template>
  <section v-if="desktop" aria-label="Filtros" class="panel flex flex-wrap items-end gap-4 p-4">
    <!-- Na barra há espaço: as opções dos segmentados não quebram linha. -->
    <div class="min-w-0 flex-1 [&_[role=radio]]:whitespace-nowrap">
      <slot />
    </div>
    <button type="button" class="btn btn-ghost btn-sm" @click="emit('limpar')">
      <Icon name="x" :size="16" /> Limpar filtros
    </button>
  </section>
  <Sheet v-else :open="open" :title="title" @close="emit('close')">
    <slot />
    <template v-if="$slots.footer" #footer>
      <slot name="footer" />
    </template>
  </Sheet>
</template>
