<script setup lang="ts">
import { ref } from 'vue'
import { useAtualizacao } from '../../composables/useAtualizacao'

// Versão nova encontrada ao abrir o app. "Depois" esconde até a próxima abertura; a Configuração
// continua oferecendo a instalação.
const { disponivel, instalando, instalar } = useAtualizacao()
const dispensado = ref(false)
</script>

<template>
  <Transition name="aviso">
    <aside
      v-if="disponivel && !dispensado"
      class="fixed bottom-4 right-4 z-[60] w-[22rem] max-w-[calc(100vw-2rem)] panel shadow-pop px-5 pt-4 pb-4"
      aria-labelledby="aviso-atualizacao"
    >
      <h2 id="aviso-atualizacao" class="text-[15px] font-semibold">Versão {{ disponivel.versao }} disponível</h2>
      <p class="meta mt-0.5">Você está na {{ disponivel.versaoAtual }}. O app reinicia ao instalar.</p>
      <p v-if="disponivel.notas" class="mt-2 text-sm text-ink-700 whitespace-pre-line max-h-32 overflow-y-auto">{{ disponivel.notas }}</p>
      <div class="mt-4 flex justify-end gap-2">
        <button type="button" class="btn btn-secondary" :disabled="instalando" @click="dispensado = true">Depois</button>
        <button type="button" class="btn btn-primary" :disabled="instalando" @click="instalar">
          {{ instalando ? 'Instalando…' : 'Instalar e reiniciar' }}
        </button>
      </div>
    </aside>
  </Transition>
</template>

<style scoped>
.aviso-enter-active { transition: opacity 0.2s ease, transform 0.24s var(--ease-enter); }
.aviso-leave-active { transition: opacity 0.14s ease, transform 0.14s var(--ease-exit); }
.aviso-enter-from, .aviso-leave-to { opacity: 0; transform: translateY(8px); }
</style>
