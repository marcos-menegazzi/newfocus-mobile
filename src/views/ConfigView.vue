<script setup lang="ts">
import { computed, reactive, ref } from 'vue'
import { useAuthStore } from '../stores/auth'
import { run } from '../db/connection'
import AppShell from '../components/AppShell.vue'
import FieldError from '../components/FieldError.vue'
import AvisoImportacao from '../components/AvisoImportacao.vue'
import { useToast } from '../composables/useToast'
import { APP_VERSION, buildDateLabel } from '../lib/appInfo'

const auth = useAuthStore()
const buildDate = buildDateLabel()
const { notify } = useToast()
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
    <!-- Desktop: o servidor numa linha (título, campo e botão) e as informações em células lado a lado. -->
    <div class="page">
      <section class="panel p-4 space-y-4 desk:lg:grid desk:lg:grid-cols-[minmax(0,1fr)_minmax(0,36rem)_auto] desk:lg:items-start desk:lg:gap-x-6 desk:lg:space-y-0 desk:lg:px-5 desk:lg:py-5">
        <div>
          <h2 class="section-title">Servidor</h2>
          <p class="meta mt-0.5">Endereço usado para sincronizar e consultar o sistema.</p>
        </div>
        <label class="block">
          <span class="label desk:lg:leading-5">Endereço do servidor</span>
          <input v-model="form.server" type="text" inputmode="url" autocapitalize="off" autocorrect="off" class="input" :aria-invalid="!!erro" aria-describedby="erro-servidor" @input="erro = ''" />
          <FieldError id="erro-servidor" :msg="erro" />
        </label>
        <button type="button" class="btn btn-primary w-full desk:lg:mt-[1.625rem] desk:lg:w-auto" :disabled="!alterado" @click="save">Salvar servidor</button>
      </section>

      <dl class="list desk:md:flex desk:md:flex-wrap desk:md:gap-px desk:md:divide-y-0 desk:md:bg-ink-100">
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:md:flex-1 desk:md:basis-44 desk:md:flex-col desk:md:justify-start desk:md:gap-1 desk:md:bg-surface">
          <dt class="text-ink-500">Usuário</dt>
          <dd class="font-medium">{{ auth.usuario?.usuario }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:md:flex-1 desk:md:basis-44 desk:md:flex-col desk:md:justify-start desk:md:gap-1 desk:md:bg-surface">
          <dt class="text-ink-500">Licenciada</dt>
          <dd class="font-medium tabular-nums">{{ auth.usuario?.codlic }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:md:flex-1 desk:md:basis-44 desk:md:flex-col desk:md:justify-start desk:md:gap-1 desk:md:bg-surface">
          <dt class="text-ink-500">ID do cliente</dt>
          <dd class="font-medium">{{ auth.usuario?.id }}</dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:md:flex-1 desk:md:basis-44 desk:md:flex-col desk:md:justify-start desk:md:gap-1 desk:md:bg-surface">
          <dt class="text-ink-500">Versão do app</dt>
          <dd class="text-right desk:md:text-left">
            <span class="font-medium tabular-nums">{{ APP_VERSION }}</span>
            <span class="meta block tabular-nums">compilada em {{ buildDate }}</span>
          </dd>
        </div>
        <div class="flex justify-between gap-4 px-4 py-3.5 desk:md:flex-1 desk:md:basis-44 desk:md:flex-col desk:md:justify-start desk:md:gap-1 desk:md:bg-surface">
          <dt class="text-ink-500">Versão no servidor</dt>
          <dd class="font-medium tabular-nums">{{ auth.usuario?.versao }}</dd>
        </div>
        <AvisoImportacao detalhado />
      </dl>
    </div>
  </AppShell>
</template>
