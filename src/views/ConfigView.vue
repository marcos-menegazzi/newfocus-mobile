<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { run } from '../db/connection'
import AppShell from '../components/AppShell.vue'
import FieldError from '../components/FieldError.vue'
import AvisoImportacao from '../components/AvisoImportacao.vue'
import { useToast } from '../composables/useToast'
import { APP_VERSION, buildDateLabel } from '../lib/appInfo'
import { useDesktop } from '../composables/useDesktop'
import { useAtualizacao } from '../composables/useAtualizacao'

const auth = useAuthStore()
const buildDate = buildDateLabel()
const { notify } = useToast()
const desktop = useDesktop()
const { disponivel, verificacao, instalando, verificar, instalar } = useAtualizacao()
const form = reactive({ server: auth.usuario?.server ?? '' })
const erro = ref('')
const alterado = computed(() => form.server.trim().toLowerCase() !== (auth.usuario?.server ?? ''))

async function save() {
  const server = form.server.trim().toLowerCase()
  if (!server) {
    erro.value = 'Informe o endereço do servidor.'
    return
  }
  try {
    await run('UPDATE usuario SET server = ?', [server])
    if (auth.usuario) auth.usuario.server = server
    notify('Servidor atualizado', 'success')
  } catch (e) {
    notify(e instanceof Error ? e.message : 'Não foi possível salvar', 'error')
  }
}
</script>

<template>
  <AppShell title="Configuração">
    <!-- Desktop: pela largura do conteúdo (container, sem o menu lateral), não da janela. O servidor
         fica com o título em cima e o campo ao lado do botão; com espaço, tudo numa linha. As
         informações viram células lado a lado: 3 + 2 e, com espaço, as cinco numa linha. -->
    <div class="page desk:@container">
      <section class="panel p-4 space-y-4 desk:@xl:grid desk:@xl:grid-cols-[minmax(0,1fr)_auto] desk:@xl:items-start desk:@xl:gap-x-6 desk:@xl:gap-y-3 desk:@xl:space-y-0 desk:@xl:px-5 desk:@xl:py-5 desk:@4xl:grid-cols-[minmax(14rem,1fr)_minmax(0,36rem)_auto]">
        <div class="desk:@xl:col-span-2 desk:@4xl:col-span-1">
          <h2 class="section-title">Servidor</h2>
          <p class="meta mt-0.5">Endereço usado para sincronizar e consultar o sistema.</p>
        </div>
        <label class="block">
          <span class="label desk:@xl:leading-5">Endereço do servidor</span>
          <input v-model="form.server" type="text" inputmode="url" autocapitalize="off" autocorrect="off" class="input" :aria-invalid="!!erro" aria-describedby="erro-servidor" @input="erro = ''" />
          <FieldError id="erro-servidor" :msg="erro" />
        </label>
        <button type="button" class="btn btn-primary w-full desk:@xl:mt-[1.625rem] desk:@xl:w-auto" :disabled="!alterado" @click="save">Salvar servidor</button>
      </section>

      <dl class="list desk:@xl:flex desk:@xl:flex-wrap desk:@xl:gap-px desk:@xl:divide-y-0 desk:@xl:bg-ink-100">
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:@xl:flex-1 desk:@xl:basis-[30%] desk:@xl:flex-col desk:@xl:justify-start desk:@xl:gap-1 desk:@xl:bg-surface desk:@5xl:basis-0">
          <dt class="text-ink-500">Usuário</dt>
          <dd class="font-medium">{{ auth.usuario?.usuario }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:@xl:flex-1 desk:@xl:basis-[30%] desk:@xl:flex-col desk:@xl:justify-start desk:@xl:gap-1 desk:@xl:bg-surface desk:@5xl:basis-0">
          <dt class="text-ink-500">Licenciada</dt>
          <dd class="font-medium tabular-nums">{{ auth.usuario?.codlic }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:@xl:flex-1 desk:@xl:basis-[30%] desk:@xl:flex-col desk:@xl:justify-start desk:@xl:gap-1 desk:@xl:bg-surface desk:@5xl:basis-0">
          <dt class="text-ink-500">ID do cliente</dt>
          <dd class="font-medium">{{ auth.usuario?.id }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:@xl:flex-1 desk:@xl:basis-[30%] desk:@xl:flex-col desk:@xl:justify-start desk:@xl:gap-1 desk:@xl:bg-surface desk:@5xl:basis-0">
          <dt class="text-ink-500">Versão do app</dt>
          <dd class="text-right desk:@xl:text-left">
            <span class="font-medium tabular-nums">{{ APP_VERSION }}</span>
            <span class="meta block tabular-nums">compilada em {{ buildDate }}</span>
            <!-- Só no desktop: o celular se atualiza pela loja. -->
            <span v-if="desktop" class="mt-2 flex flex-col items-end gap-1.5 desk:@xl:items-start">
              <button v-if="disponivel" type="button" class="btn btn-primary" :disabled="instalando" @click="instalar">
                {{ instalando ? 'Instalando…' : 'Instalar e reiniciar' }}
              </button>
              <button v-else type="button" class="btn btn-secondary" :disabled="verificacao?.estado === 'verificando'" @click="verificar(true)">
                Verificar atualizações
              </button>
              <span class="meta" role="status">
                <template v-if="disponivel">Versão {{ disponivel.versao }} disponível</template>
                <template v-else-if="verificacao?.estado === 'verificando'">Verificando…</template>
                <template v-else-if="verificacao?.estado === 'em-dia'">Você está na versão mais recente.</template>
                <template v-else-if="verificacao?.estado === 'falhou'">Não foi possível verificar: {{ verificacao.detalhe }}</template>
              </span>
            </span>
          </dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:@xl:flex-1 desk:@xl:basis-[30%] desk:@xl:flex-col desk:@xl:justify-start desk:@xl:gap-1 desk:@xl:bg-surface desk:@5xl:basis-0">
          <dt class="text-ink-500">Versão no servidor</dt>
          <dd class="font-medium tabular-nums">{{ auth.usuario?.versao }}</dd>
        </div>
        <AvisoImportacao detalhado />
      </dl>
    </div>
  </AppShell>
</template>
