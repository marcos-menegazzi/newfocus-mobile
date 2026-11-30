// Arquivos no desktop: PDFs gerados pelo app ficam em <cache do app>/pdf e abrem no leitor
// padrão; PDFs e páginas do servidor abrem no navegador padrão.
import { appCacheDir, join } from '@tauri-apps/api/path'
import { BaseDirectory, exists, mkdir, remove, writeFile } from '@tauri-apps/plugin-fs'
import { openPath, openUrl } from '@tauri-apps/plugin-opener'

const PASTA = 'pdf'
const noCache = { baseDir: BaseDirectory.AppCache }

const dois = (n: number) => String(n).padStart(2, '0')

/**
 * `base-AAAAMMDDHHmmss.pdf`. No Windows o leitor de PDF trava o arquivo aberto: reimprimir
 * com o mesmo nome falharia.
 */
export function nomePdfUnico(base: string, agora = new Date()): string {
  const carimbo = `${agora.getFullYear()}${dois(agora.getMonth() + 1)}${dois(agora.getDate())}` +
    `${dois(agora.getHours())}${dois(agora.getMinutes())}${dois(agora.getSeconds())}`
  return `${base}-${carimbo}.pdf`
}

export async function abrirPdfLocal(nome: string, dados: Uint8Array): Promise<void> {
  await mkdir(PASTA, { ...noCache, recursive: true })
  await writeFile(`${PASTA}/${nome}`, dados, noCache)
  await openPath(await join(await appCacheDir(), PASTA, nome))
}

export async function abrirUrlExterna(url: string): Promise<void> {
  await openUrl(url)
}

/** Ao sair da conta: nada do usuário anterior fica no computador. */
export async function apagarPdfsLocais(): Promise<void> {
  if (await exists(PASTA, noCache)) await remove(PASTA, { ...noCache, recursive: true })
}
