import { createApp } from 'vue'
import { createPinia } from 'pinia'
import { Capacitor, SystemBars, SystemBarsStyle, SystemBarType } from '@capacitor/core'
import { StatusBar, Style } from '@capacitor/status-bar'
import { SplashScreen } from '@capacitor/splash-screen'
import { defineCustomElements as jeepSqlite } from 'jeep-sqlite/loader'
import App from './App.vue'
import { ehDesktop, marcarDesktop } from './platform'
import { bloquearMenuContexto } from './platform/menuContexto'
import router from './router'
import './style.css'

// No desktop o banco é o SQLite do Tauri: o jeep-sqlite (banco no navegador) não é usado.
if (!ehDesktop()) jeepSqlite(window)

if (ehDesktop()) bloquearMenuContexto()
marcarDesktop()

const app = createApp(App)
app.use(createPinia())
app.use(router)
app.mount('#app')

if (Capacitor.isNativePlatform()) {
  // Todas as telas têm topo azul-marinho (ícones claros) e base creme (ícones escuros).
  // O SystemBars reaplica o próprio estilo quando a tela gira, por isso recebe os dois também.
  StatusBar.setStyle({ style: Style.Dark })
  StatusBar.setBackgroundColor({ color: '#1b3350' })
  SystemBars.setStyle({ style: SystemBarsStyle.Dark, bar: SystemBarType.StatusBar })
  SystemBars.setStyle({ style: SystemBarsStyle.Light, bar: SystemBarType.NavigationBar })
  SplashScreen.hide()
}
