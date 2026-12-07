<script setup lang="ts">
import EmptyState from '../EmptyState.vue'
import ItemPedido, { type DetalheItem } from '../ItemPedido.vue'
import LegendaDestaque from '../LegendaDestaque.vue'

// No desktop largo, os itens do pedido ficam à vista ao lado da busca de produtos,
// no lugar da aba "No pedido" do celular.
defineProps<{
  itens: any[]
  detalhes: (item: any) => DetalheItem[]
  aberto: boolean
  divergentes: boolean
}>()
const emit = defineEmits<{ (e: 'editar', item: any): void; (e: 'excluir', item: any): void }>()
</script>

<template>
  <aside
    aria-label="Itens do pedido"
    class="panel sticky top-[calc(3.5rem+env(safe-area-inset-top)+4rem)] flex max-h-[calc(100dvh-3.5rem-4rem-9rem)] flex-col overflow-hidden"
  >
    <div class="border-b border-ink-100 px-4 pt-4 pb-3">
      <h2 class="section-title">No pedido ({{ itens.length }})</h2>
      <LegendaDestaque v-if="divergentes" class="mt-1.5" />
    </div>
    <EmptyState v-if="itens.length === 0" icon="cart" label="Nenhum item no pedido" :hint="aberto ? 'Escolha os produtos ao lado.' : undefined" />
    <ul v-else class="divide-y divide-ink-100 overflow-y-auto overscroll-contain">
      <li v-for="i in itens" :key="i.idpedido" class="px-4 py-3">
        <ItemPedido
          :item="i"
          :detalhes="detalhes(i)"
          editavel
          :bloqueado="!aberto"
          @editar="emit('editar', i)"
          @excluir="emit('excluir', i)"
        />
      </li>
    </ul>
  </aside>
</template>
