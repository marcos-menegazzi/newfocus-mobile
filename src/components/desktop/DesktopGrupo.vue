<script lang="ts">
import { defineComponent, h } from 'vue'
import { useDesktop } from '../../composables/useDesktop'

/**
 * Agrupa elementos só no desktop: lá, os filhos ficam num `div` com as classes recebidas
 * (colunas, grade). No celular não há elemento nenhum, e o DOM fica exatamente como antes.
 */
export default defineComponent({
  name: 'DesktopGrupo',
  inheritAttrs: false,
  setup(_, { attrs, slots }) {
    const desktop = useDesktop()
    return () => (desktop ? h('div', attrs, slots.default?.()) : slots.default?.())
  },
})
</script>
