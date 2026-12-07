<script setup lang="ts">
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import BottomNav from './BottomNav.vue'
import Sidebar from './Sidebar.vue'
import Icon from './Icon.vue'
import DesktopGrupo from './desktop/DesktopGrupo.vue'
import { useDesktop } from '../composables/useDesktop'
import { useTeclado } from '../composables/useTeclado'
import { useTelaLarga } from '../composables/useTelaLarga'
import { voltaAoInicio } from '../lib/navegacao'
import { useAuthStore } from '../stores/auth'

const props = defineProps<{ title?: string; subtitle?: string; back?: boolean }>()

const router = useRouter()
const auth = useAuthStore()
const open = ref(false)

// Telas de primeiro nível têm a barra inferior; nas de detalhe vale a seta Voltar.
// Com o teclado aberto ela sai, para sobrar tela para o que se digita.
const { tecladoAberto } = useTeclado()
// Em tela larga o menu fica fixo à esquerda: a barra inferior não é necessária.
const { telaLarga } = useTelaLarga()
const comBarra = computed(() => !telaLarga.value && !props.back && !tecladoAberto.value)
// No desktop o conteúdo aproveita a janela; no tablet deitado segue a coluna de leitura.
// Lá, as ações do rodapé ficam à direita (DesktopGrupo), do tamanho do que mostram: um botão
// `w-full` fica com a largura do texto (mínimo de 18rem), sem esticar pela janela.
const desktop = useDesktop()
const largura = computed(() => (telaLarga.value ? (desktop ? 'max-w-[100rem]' : 'max-w-4xl') : 'max-w-2xl'))

function goBack() {
  if (voltaAoInicio()) router.replace({ name: auth.homeRoute })
  else if (window.history.length > 1) router.back()
  else router.push({ name: auth.homeRoute })
}
</script>

<template>
  <div class="min-h-dvh bg-cream text-ink-900 flex flex-col" :class="{ 'pl-(--largura-menu)': telaLarga }">
    <Sidebar v-if="telaLarga" fixo />
    <Sidebar v-else-if="!back" :open="open" @close="open = false" />

    <header class="sticky top-0 z-20 app-bar on-navy safe-top">
      <div class="flex items-center gap-1 h-14 px-2 mx-auto" :class="largura">
        <button v-if="back" type="button" class="icon-btn" aria-label="Voltar" @click="goBack">
          <Icon name="back" :size="22" />
        </button>
        <div class="min-w-0 flex-1" :class="back ? 'px-1' : 'px-2'">
          <h1 class="text-[17px] font-semibold leading-tight truncate" :title="title">{{ title ?? 'NewFocus' }}</h1>
          <p v-if="subtitle" class="text-xs text-cream-dim truncate">{{ subtitle }}</p>
        </div>
        <div class="flex items-center gap-1 shrink-0">
          <slot name="actions" />
        </div>
      </div>
    </header>

    <main class="flex-1 w-full mx-auto outline-none" :class="largura" tabindex="-1">
      <slot />
    </main>

    <div v-if="$slots.footer || comBarra" class="sticky bottom-0 z-10">
      <div v-if="$slots.footer" class="bg-surface border-t border-ink-200" :class="comBarra ? '' : 'safe-bottom'">
        <div class="mx-auto px-4 py-3" :class="largura">
          <DesktopGrupo class="ml-auto w-fit min-w-72 max-w-full">
            <slot name="footer" />
          </DesktopGrupo>
        </div>
      </div>
      <BottomNav v-if="comBarra" :menu-aberto="open" @menu="open = true" />
    </div>
  </div>
</template>
