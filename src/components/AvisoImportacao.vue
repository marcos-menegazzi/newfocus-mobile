<script setup lang="ts">
import { computed } from 'vue'
import Icon from './Icon.vue'
import { diagnosticoComProblema, lerDiagnostico, type ResultadoImportacao } from '../db/legacy'

/**
 * Resultado da importação dos dados do app antigo.
 * - padrão: só aparece quando há problema (falha ou conflito), como alerta;
 * - `detalhado`: linha da Configuração, sempre visível quando houve tentativa (para o suporte).
 */
const props = defineProps<{ detalhado?: boolean }>()

const diag = lerDiagnostico()
const problema = diagnosticoComProblema(diag)

const TITULOS: Record<ResultadoImportacao, string> = {
  importado: 'Importados',
  recuperado: 'Recuperados após uma falha anterior',
  'sem-banco-antigo': 'Nenhum dado do app antigo no aparelho',
  descartado: 'Guardados como backup (nada pendente)',
  conflito: 'Não importados: há dados não enviados nos dois apps',
  erro: 'Falha ao importar',
}

const quando = computed(() => (diag ? new Date(diag.quando).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' }) : ''))
const mensagem = computed(() => diag?.mensagem?.replace(/[.\s]+$/, '') ?? '')
const visivel = computed(() => !!diag && (props.detalhado || problema))
</script>

<template>
  <template v-if="visivel && diag">
    <!-- No desktop, célula da faixa de informações da Configuração. -->
    <div v-if="detalhado" class="flex justify-between gap-4 px-4 py-3.5 desk:@xl:flex-1 desk:@xl:basis-[30%] desk:@xl:flex-col desk:@xl:justify-start desk:@xl:gap-1 desk:@xl:bg-surface desk:@5xl:basis-full">
      <dt class="text-ink-500 shrink-0">Dados do app antigo</dt>
      <dd class="text-right min-w-0 desk:@xl:text-left">
        <span class="font-medium" :class="problema ? 'text-danger-700' : ''">{{ TITULOS[diag.resultado] }}</span>
        <span class="meta block tabular-nums">{{ quando }}</span>
        <span v-if="mensagem" class="meta block break-words">{{ mensagem }}</span>
        <span v-if="diag.aparelho" class="meta block break-words">{{ diag.aparelho }}</span>
      </dd>
    </div>

    <p v-else-if="diag.resultado === 'erro'" class="alert alert-danger" role="alert">
      <Icon name="alert" class="mt-px shrink-0" />
      <span>
        Os dados do aplicativo antigo não foram trazidos: {{ mensagem }}. Feche e abra o app para tentar de novo.
        Se continuar, avise o suporte: os pedidos do app antigo continuam guardados no aparelho.
      </span>
    </p>

    <p v-else class="alert alert-warn" role="status">
      <Icon name="alert" class="mt-px shrink-0" />
      <span>{{ mensagem }}.</span>
    </p>
  </template>
</template>
