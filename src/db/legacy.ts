import { Capacitor, registerPlugin } from '@capacitor/core'
import { Directory, Filesystem } from '@capacitor/filesystem'
import { DB_NAME } from './schema'
import { CONTAGEM_PENDENCIAS } from './pendencias'

/**
 * Importação do banco do app Cordova antigo (mesmo bundle id `com.cordova.newfocus`).
 *
 * O app antigo usava cordova-sqlite-ext com `{ name: 'newfocus.db', location: 'default' }`:
 *   - Android: <dados do app>/databases/newfocus.db
 *   - iOS:     Library/LocalDatabase/newfocus.db
 * O @capacitor-community/sqlite procura `<nome>SQLite.db`:
 *   - Android: <dados do app>/databases/newfocusSQLite.db
 *   - iOS:     Documents/newfocusSQLite.db
 *
 * Quando o app novo é instalado por cima do antigo, o arquivo antigo é copiado para o
 * local/nome esperado antes da primeira conexão. As colunas que faltarem são
 * acrescentadas depois por `upgradeSchema`.
 *
 * No Android os arquivos são lidos pelo plugin nativo `BancoAntigo` (MainActivity), e não pelo
 * @capacitor/filesystem: este trata a pasta "databases" como armazenamento externo e, no
 * Android 12 ou anterior, falha por falta de permissão. A falha era tomada por "não há banco
 * antigo" e o app abria vazio, pedindo login.
 */
export const LEGACY_DB_NAME = 'newfocus.db'
const NEW_DB_FILE = `${DB_NAME.replace(/\.db$/, '')}SQLite.db`

/** Sufixo dado aos arquivos antigos após a importação: mantém um backup e impede reimportar. */
export const BACKUP_SUFFIX = '.importado'
/** Sufixo do banco antigo deixado de lado: nada nele que o banco atual não tenha (ver `decidirRecuperacao`). */
export const DESCARTE_SUFFIX = '.descartado'

// -wal: o Android pode abrir o banco em WAL; transações ainda não consolidadas ficam nele.
// -journal: rollback journal "quente" de uma transação interrompida.
// -shm não é copiado: é só um índice do WAL, recriado ao abrir.
const SIDECARS = ['-wal', '-journal']

/** Folga além do tamanho do banco: o SQLite ainda precisa de espaço para abrir e ajustar o schema. */
const FOLGA_BYTES = 10 * 1024 * 1024

export interface LegacyFs {
  exists(path: string): Promise<boolean>
  copy(from: string, to: string): Promise<void>
  rename(from: string, to: string): Promise<void>
  remove(path: string): Promise<void>
  /** Tamanho em bytes. Sem ele (e sem `freeSpace`) o espaço livre não é conferido. */
  size?(path: string): Promise<number>
  /** Bytes livres na partição dos bancos. */
  freeSpace?(): Promise<number>
}

export interface LegacyPaths {
  oldDb: string
  newDb: string
}

export interface CopyOptions {
  /**
   * Substitui um banco novo que já exista. Só quando `decidirRecuperacao` manda: banco atual
   * vazio, ou sem nada que não esteja no servidor.
   */
  substituir?: boolean
}

const mb = (bytes: number) => `${(bytes / 1024 / 1024).toFixed(1).replace('.', ',')} MB`

/** Sem espaço para a cópia: o banco atual e o antigo ficam como estão. */
async function conferirEspaco(fs: LegacyFs, oldDb: string): Promise<void> {
  if (!fs.size || !fs.freeSpace) return
  let precisa = 0
  for (const s of ['', ...SIDECARS]) {
    if (await fs.exists(oldDb + s)) precisa += await fs.size(oldDb + s)
  }
  const livre = await fs.freeSpace()
  if (livre < precisa + FOLGA_BYTES) {
    throw new Error(
      `espaço insuficiente no aparelho: a cópia precisa de ${mb(precisa + FOLGA_BYTES)} e há ${mb(livre)} livres. ` +
        'Libere espaço e abra o app de novo',
    )
  }
}

/**
 * Copia o banco antigo para o caminho do novo. Retorna `true` se importou.
 * Só age quando o antigo existe e o banco novo ainda não existe (ou `substituir`).
 *
 * A cópia vai primeiro para `<novo>.tmp` (e `.tmp-wal`, `.tmp-journal`); o banco atual só é
 * trocado depois que a cópia está inteira. Se algo falhar antes disso, nada muda.
 */
export async function copyLegacyDatabase(
  fs: LegacyFs,
  paths: LegacyPaths,
  { substituir = false }: CopyOptions = {},
): Promise<boolean> {
  const { oldDb, newDb } = paths
  if (!(await fs.exists(oldDb))) return false
  if ((await fs.exists(newDb)) && !substituir) return false

  const tmp = `${newDb}.tmp`
  const removeIfExists = async (p: string) => {
    if (await fs.exists(p)) await fs.remove(p)
  }
  const limparTmp = async () => {
    for (const s of ['', ...SIDECARS]) await removeIfExists(tmp + s)
  }

  // Restos de uma tentativa interrompida.
  await limparTmp()
  await conferirEspaco(fs, oldDb)

  try {
    for (const s of SIDECARS) {
      if (await fs.exists(oldDb + s)) await fs.copy(oldDb + s, tmp + s)
    }
    await fs.copy(oldDb, tmp)
  } catch (e) {
    await limparTmp().catch(() => {})
    throw e
  }

  // Troca. O banco principal sai primeiro: se o app for fechado no meio, o banco novo não
  // existe e o antigo continua no lugar, então a próxima abertura importa de novo.
  for (const s of ['', ...SIDECARS, '-shm']) await removeIfExists(newDb + s)
  for (const s of SIDECARS) {
    if (await fs.exists(tmp + s)) await fs.rename(tmp + s, newDb + s)
  }
  await fs.rename(tmp, newDb)

  // Backup do original. Falha aqui não invalida a importação (o banco novo já existe).
  await renomearAntigo(fs, oldDb, BACKUP_SUFFIX)
  return true
}

/** Renomeia o banco antigo e os arquivos dele. Nunca lança. */
async function renomearAntigo(fs: LegacyFs, oldDb: string, sufixo: string): Promise<void> {
  for (const s of ['', ...SIDECARS, '-shm']) {
    try {
      if (await fs.exists(oldDb + s)) await fs.rename(oldDb + s, oldDb + s + sufixo)
    } catch {
      /* ignora */
    }
  }
}

/**
 * O banco antigo ainda está no lugar original: nunca foi importado com sucesso
 * (depois de importado ele é renomeado para `.importado`).
 */
export async function legacyPendente(fs: LegacyFs, paths: LegacyPaths): Promise<boolean> {
  return fs.exists(paths.oldDb)
}

export type Recuperacao = 'importar' | 'descartar' | 'conflito'

/**
 * O que fazer quando o banco antigo ficou para trás (importação que falhou) e o app já tem um
 * banco próprio.
 *
 * - Banco atual vazio, ou sem nada pendente: importa. O que o banco atual tem já está no
 *   servidor; o antigo pode ter pedidos que nunca foram enviados.
 * - Antigo comprovadamente sem pendências e o atual com: o antigo não tem nada a acrescentar.
 * - Os dois com pendências (ou o antigo ilegível): não mexe em nada e avisa (suporte).
 *
 * `antigoPendente` null = não foi possível ler o banco antigo.
 */
export function decidirRecuperacao(
  atual: { vazio: boolean; pendente: boolean },
  antigoPendente: boolean | null,
): Recuperacao {
  if (atual.vazio) return 'importar'
  if (antigoPendente === false) return 'descartar'
  return atual.pendente ? 'conflito' : 'importar'
}

// --- Diagnóstico -------------------------------------------------------------------------

export type ResultadoImportacao =
  | 'importado'
  | 'recuperado'
  | 'sem-banco-antigo'
  | 'descartado'
  | 'conflito'
  | 'erro'

export interface DiagnosticoImportacao {
  resultado: ResultadoImportacao
  /** ISO 8601. */
  quando: string
  mensagem?: string
  /** Ex.: "motorola moto g200 5G · Android API 31". */
  aparelho?: string
}

const CHAVE_DIAGNOSTICO = 'newfocus.importacao'

/**
 * Último resultado da importação. Fica no localStorage da WebView, que sobrevive às
 * atualizações do app e não depende do banco (que é justamente o que pode ter falhado).
 */
export function lerDiagnostico(): DiagnosticoImportacao | null {
  try {
    const raw = localStorage.getItem(CHAVE_DIAGNOSTICO)
    return raw ? (JSON.parse(raw) as DiagnosticoImportacao) : null
  } catch {
    return null
  }
}

export function registrarDiagnostico(d: Omit<DiagnosticoImportacao, 'quando'>): void {
  // "Sem banco antigo" é o normal de toda abertura depois da importação: só vale como primeiro registro.
  if (d.resultado === 'sem-banco-antigo' && lerDiagnostico()) return
  try {
    localStorage.setItem(CHAVE_DIAGNOSTICO, JSON.stringify({ ...d, quando: new Date().toISOString() }))
  } catch {
    /* sem localStorage: segue sem diagnóstico */
  }
}

/** A importação precisa da atenção do usuário (ou do suporte). */
export function diagnosticoComProblema(d: DiagnosticoImportacao | null): boolean {
  return d?.resultado === 'erro' || d?.resultado === 'conflito'
}

// --- Plataforma --------------------------------------------------------------------------

interface BancoAntigoPlugin {
  info(): Promise<{ sdk: number; aparelho: string; livre: number }>
  existe(o: { nome: string }): Promise<{ existe: boolean }>
  tamanho(o: { nome: string }): Promise<{ bytes: number }>
  copiar(o: { de: string; para: string }): Promise<void>
  renomear(o: { de: string; para: string }): Promise<void>
  apagar(o: { nome: string }): Promise<void>
  contar(o: { nome: string; consultas: string[] }): Promise<{ totais: (number | null)[] }>
}

const BancoAntigo = registerPlugin<BancoAntigoPlugin>('BancoAntigo')

/** Android: nomes de arquivo dentro de <dados do app>/databases. */
const androidFs: LegacyFs = {
  async exists(nome) {
    return (await BancoAntigo.existe({ nome })).existe
  },
  async copy(de, para) {
    await BancoAntigo.copiar({ de, para })
  },
  async rename(de, para) {
    await BancoAntigo.renomear({ de, para })
  },
  async remove(nome) {
    await BancoAntigo.apagar({ nome })
  },
  async size(nome) {
    return (await BancoAntigo.tamanho({ nome })).bytes
  },
  async freeSpace() {
    return (await BancoAntigo.info()).livre
  },
}

const iosFs: LegacyFs = {
  async exists(path) {
    try {
      await Filesystem.stat({ path })
      return true
    } catch {
      return false
    }
  },
  async copy(from, to) {
    await Filesystem.copy({ from, to })
  },
  async rename(from, to) {
    await Filesystem.rename({ from, to })
  },
  async remove(path) {
    await Filesystem.deleteFile({ path })
  },
}

async function nativo(): Promise<{ fs: LegacyFs; paths: LegacyPaths } | null> {
  const platform = Capacitor.getPlatform()
  if (platform === 'android') {
    return { fs: androidFs, paths: { oldDb: LEGACY_DB_NAME, newDb: NEW_DB_FILE } }
  }
  if (platform === 'ios') {
    const old = await Filesystem.getUri({ directory: Directory.Library, path: `LocalDatabase/${LEGACY_DB_NAME}` })
    const neu = await Filesystem.getUri({ directory: Directory.Documents, path: NEW_DB_FILE })
    return { fs: iosFs, paths: { oldDb: old.uri, newDb: neu.uri } }
  }
  return null
}

async function aparelho(): Promise<string | undefined> {
  if (Capacitor.getPlatform() !== 'android') return Capacitor.getPlatform()
  try {
    const i = await BancoAntigo.info()
    return `${i.aparelho} · Android API ${i.sdk} · ${mb(i.livre)} livres`
  } catch {
    return undefined
  }
}

function mensagemDe(e: unknown): string {
  return e instanceof Error ? e.message : String(e)
}

/**
 * Importa o banco do app antigo, se houver. Nunca lança: em caso de erro o app segue com
 * um banco novo vazio, o arquivo antigo fica intacto e o erro fica no diagnóstico
 * (tela de login e Configuração). A próxima abertura tenta de novo.
 */
export async function importLegacyDatabase(options: CopyOptions = {}): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const n = await nativo()
    if (!n) return false
    const importou = await copyLegacyDatabase(n.fs, n.paths, options)
    if (importou) {
      registrarDiagnostico({ resultado: options.substituir ? 'recuperado' : 'importado', aparelho: await aparelho() })
    } else if (!(await n.fs.exists(n.paths.oldDb))) {
      registrarDiagnostico({ resultado: 'sem-banco-antigo', aparelho: await aparelho() })
    }
    return importou
  } catch (e) {
    console.error('Falha ao importar banco do app antigo', e)
    registrarDiagnostico({ resultado: 'erro', mensagem: mensagemDe(e), aparelho: await aparelho() })
    return false
  }
}

/** Há banco do app antigo que ainda não foi importado. Nunca lança. */
export async function legacyDatabasePendente(): Promise<boolean> {
  if (!Capacitor.isNativePlatform()) return false
  try {
    const n = await nativo()
    return !!n && (await legacyPendente(n.fs, n.paths))
  } catch (e) {
    registrarDiagnostico({ resultado: 'erro', mensagem: mensagemDe(e), aparelho: await aparelho() })
    return false
  }
}

/**
 * O banco antigo tem dados que nunca foram enviados ao servidor? null quando não dá para saber
 * (iOS, ou banco antigo ilegível).
 */
export async function legacyTemPendencias(): Promise<boolean | null> {
  if (Capacitor.getPlatform() !== 'android') return null
  try {
    const { totais } = await BancoAntigo.contar({ nome: LEGACY_DB_NAME, consultas: CONTAGEM_PENDENCIAS })
    if (totais.some((t) => (t ?? 0) > 0)) return true
    return totais.every((t) => t === 0) ? false : null
  } catch {
    return null
  }
}

/** Deixa o banco antigo de lado (renomeado, não apagado). Nunca lança. */
export async function descartarLegacy(motivo: string): Promise<void> {
  try {
    const n = await nativo()
    if (!n) return
    await renomearAntigo(n.fs, n.paths.oldDb, DESCARTE_SUFFIX)
    registrarDiagnostico({ resultado: 'descartado', mensagem: motivo, aparelho: await aparelho() })
  } catch {
    /* fica pendente; tenta de novo na próxima abertura */
  }
}
