import { beforeEach, describe, it, expect } from 'vitest'
import {
  copyLegacyDatabase,
  decidirRecuperacao,
  diagnosticoComProblema,
  legacyPendente,
  lerDiagnostico,
  registrarDiagnostico,
  type LegacyFs,
} from './legacy'

function memFs(initial: Record<string, string>): LegacyFs & { files: Record<string, string> } {
  const files = { ...initial }
  return {
    files,
    async exists(p) {
      return p in files
    },
    async copy(from, to) {
      if (!(from in files)) throw new Error(`missing ${from}`)
      files[to] = files[from]
    },
    async rename(from, to) {
      if (!(from in files)) throw new Error(`missing ${from}`)
      files[to] = files[from]
      delete files[from]
    },
    async remove(p) {
      delete files[p]
    },
  }
}

const paths = { oldDb: '/old/newfocus.db', newDb: '/new/newfocusSQLite.db' }

describe('copyLegacyDatabase', () => {
  it('copies the legacy database with its WAL to the new location and keeps a backup', async () => {
    const fs = memFs({
      '/old/newfocus.db': 'DB',
      '/old/newfocus.db-wal': 'WAL',
      '/old/newfocus.db-shm': 'SHM',
    })

    expect(await copyLegacyDatabase(fs, paths)).toBe(true)

    expect(fs.files['/new/newfocusSQLite.db']).toBe('DB')
    expect(fs.files['/new/newfocusSQLite.db-wal']).toBe('WAL')
    expect(fs.files['/new/newfocusSQLite.db-shm']).toBeUndefined()
    expect(fs.files['/new/newfocusSQLite.db.tmp']).toBeUndefined()
    // Old files renamed so the import never runs twice.
    expect(fs.files['/old/newfocus.db']).toBeUndefined()
    expect(fs.files['/old/newfocus.db.importado']).toBe('DB')
    expect(fs.files['/old/newfocus.db-wal.importado']).toBe('WAL')
  })

  it('copies a hot rollback journal too', async () => {
    const fs = memFs({ '/old/newfocus.db': 'DB', '/old/newfocus.db-journal': 'J' })
    expect(await copyLegacyDatabase(fs, paths)).toBe(true)
    expect(fs.files['/new/newfocusSQLite.db-journal']).toBe('J')
  })

  it('does nothing when the new database already exists', async () => {
    const fs = memFs({ '/old/newfocus.db': 'OLD', '/new/newfocusSQLite.db': 'NEW' })
    expect(await copyLegacyDatabase(fs, paths)).toBe(false)
    expect(fs.files['/new/newfocusSQLite.db']).toBe('NEW')
    expect(fs.files['/old/newfocus.db']).toBe('OLD')
  })

  it('does nothing when there is no legacy database', async () => {
    const fs = memFs({})
    expect(await copyLegacyDatabase(fs, paths)).toBe(false)
    expect(fs.files).toEqual({})
  })

  it('discards leftovers from an interrupted previous attempt', async () => {
    const fs = memFs({
      '/old/newfocus.db': 'DB',
      '/new/newfocusSQLite.db.tmp': 'PARTIAL',
      '/new/newfocusSQLite.db-wal': 'STALE',
    })
    expect(await copyLegacyDatabase(fs, paths)).toBe(true)
    expect(fs.files['/new/newfocusSQLite.db']).toBe('DB')
    expect(fs.files['/new/newfocusSQLite.db-wal']).toBeUndefined()
  })

  it('leaves no new database behind when the copy fails', async () => {
    const fs = memFs({ '/old/newfocus.db': 'DB' })
    fs.copy = async () => {
      throw new Error('disk full')
    }
    await expect(copyLegacyDatabase(fs, paths)).rejects.toThrow('disk full')
    expect(fs.files['/new/newfocusSQLite.db']).toBeUndefined()
    expect(fs.files['/old/newfocus.db']).toBe('DB')
  })

  it('replaces an existing (empty) new database when asked to', async () => {
    const fs = memFs({
      '/old/newfocus.db': 'OLD',
      '/new/newfocusSQLite.db': 'EMPTY',
      '/new/newfocusSQLite.db-wal': 'EMPTY-WAL',
      '/new/newfocusSQLite.db-shm': 'EMPTY-SHM',
    })
    expect(await copyLegacyDatabase(fs, paths, { substituir: true })).toBe(true)
    expect(fs.files['/new/newfocusSQLite.db']).toBe('OLD')
    expect(fs.files['/new/newfocusSQLite.db-wal']).toBeUndefined()
    expect(fs.files['/new/newfocusSQLite.db-shm']).toBeUndefined()
    expect(fs.files['/old/newfocus.db.importado']).toBe('OLD')
  })

  it('keeps the new database when there is nothing to replace it with', async () => {
    const fs = memFs({ '/new/newfocusSQLite.db': 'NEW' })
    expect(await copyLegacyDatabase(fs, paths, { substituir: true })).toBe(false)
    expect(fs.files['/new/newfocusSQLite.db']).toBe('NEW')
  })
})

describe('legacyPendente', () => {
  it('is true while the legacy database was never imported (not renamed to backup)', async () => {
    expect(await legacyPendente(memFs({ '/old/newfocus.db': 'DB' }), paths)).toBe(true)
  })

  it('is false after a successful import or without a legacy app', async () => {
    expect(await legacyPendente(memFs({ '/old/newfocus.db.importado': 'DB' }), paths)).toBe(false)
    expect(await legacyPendente(memFs({}), paths)).toBe(false)
  })
})

const MB = 1024 * 1024

describe('copyLegacyDatabase: espaço livre', () => {
  function comEspaco(initial: Record<string, string>, livre: number, tamanhos: Record<string, number>) {
    const fs = memFs(initial)
    fs.size = async (p) => tamanhos[p] ?? 0
    fs.freeSpace = async () => livre
    return fs
  }

  it('não copia nada quando falta espaço e diz quanto precisa', async () => {
    const fs = comEspaco({ '/old/newfocus.db': 'DB', '/old/newfocus.db-wal': 'WAL' }, 50 * MB, {
      '/old/newfocus.db': 60 * MB,
      '/old/newfocus.db-wal': 2 * MB,
    })
    await expect(copyLegacyDatabase(fs, paths)).rejects.toThrow(/espaço insuficiente.*72,0 MB.*50,0 MB/)
    expect(Object.keys(fs.files).sort()).toEqual(['/old/newfocus.db', '/old/newfocus.db-wal'])
  })

  it('copia quando há espaço para o banco e a folga', async () => {
    const fs = comEspaco({ '/old/newfocus.db': 'DB' }, 80 * MB, { '/old/newfocus.db': 60 * MB })
    expect(await copyLegacyDatabase(fs, paths)).toBe(true)
    expect(fs.files['/new/newfocusSQLite.db']).toBe('DB')
  })
})

describe('copyLegacyDatabase: substituição segura', () => {
  it('mantém o banco atual intacto quando a cópia falha', async () => {
    const fs = memFs({
      '/old/newfocus.db': 'OLD',
      '/old/newfocus.db-wal': 'OLD-WAL',
      '/new/newfocusSQLite.db': 'CUR',
      '/new/newfocusSQLite.db-wal': 'CUR-WAL',
    })
    const copy = fs.copy
    fs.copy = async (from, to) => {
      if (from === '/old/newfocus.db') throw new Error('I/O')
      await copy(from, to)
    }
    await expect(copyLegacyDatabase(fs, paths, { substituir: true })).rejects.toThrow('I/O')
    expect(fs.files['/new/newfocusSQLite.db']).toBe('CUR')
    expect(fs.files['/new/newfocusSQLite.db-wal']).toBe('CUR-WAL')
    expect(fs.files['/new/newfocusSQLite.db.tmp-wal']).toBeUndefined()
    expect(fs.files['/old/newfocus.db']).toBe('OLD')
  })

  it('troca o banco atual e o WAL dele pelos do app antigo', async () => {
    const fs = memFs({
      '/old/newfocus.db': 'OLD',
      '/old/newfocus.db-wal': 'OLD-WAL',
      '/new/newfocusSQLite.db': 'CUR',
      '/new/newfocusSQLite.db-wal': 'CUR-WAL',
      '/new/newfocusSQLite.db-shm': 'CUR-SHM',
    })
    expect(await copyLegacyDatabase(fs, paths, { substituir: true })).toBe(true)
    expect(fs.files['/new/newfocusSQLite.db']).toBe('OLD')
    expect(fs.files['/new/newfocusSQLite.db-wal']).toBe('OLD-WAL')
    expect(fs.files['/new/newfocusSQLite.db-shm']).toBeUndefined()
    expect(Object.keys(fs.files).filter((f) => f.includes('.tmp'))).toEqual([])
  })

  it('descarta restos de cópia interrompida, inclusive o WAL temporário', async () => {
    const fs = memFs({
      '/old/newfocus.db': 'DB',
      '/new/newfocusSQLite.db.tmp': 'PARTIAL',
      '/new/newfocusSQLite.db.tmp-wal': 'PARTIAL-WAL',
    })
    expect(await copyLegacyDatabase(fs, paths)).toBe(true)
    expect(fs.files['/new/newfocusSQLite.db-wal']).toBeUndefined()
    expect(Object.keys(fs.files).filter((f) => f.includes('.tmp'))).toEqual([])
  })
})

describe('decidirRecuperacao', () => {
  it('importa sobre um banco vazio, mesmo sem conseguir ler o antigo', () => {
    expect(decidirRecuperacao({ vazio: true, pendente: false }, null)).toBe('importar')
    expect(decidirRecuperacao({ vazio: true, pendente: false }, false)).toBe('importar')
  })

  it('importa quando o vendedor já entrou de novo mas não tem nada pendente aqui', () => {
    // Caso do Android 12: importação falhou, login e sincronização feitos no app novo.
    expect(decidirRecuperacao({ vazio: false, pendente: false }, true)).toBe('importar')
    expect(decidirRecuperacao({ vazio: false, pendente: false }, null)).toBe('importar')
  })

  it('deixa o antigo de lado quando ele não tem nada pendente', () => {
    expect(decidirRecuperacao({ vazio: false, pendente: false }, false)).toBe('descartar')
    expect(decidirRecuperacao({ vazio: false, pendente: true }, false)).toBe('descartar')
  })

  it('não mexe em nada quando os dois têm pendências (ou o antigo é ilegível)', () => {
    expect(decidirRecuperacao({ vazio: false, pendente: true }, true)).toBe('conflito')
    expect(decidirRecuperacao({ vazio: false, pendente: true }, null)).toBe('conflito')
  })
})

describe('diagnóstico da importação', () => {
  beforeEach(() => localStorage.clear())

  it('guarda o último resultado com data', () => {
    registrarDiagnostico({ resultado: 'erro', mensagem: 'Falha ao copiar: I/O' })
    const d = lerDiagnostico()
    expect(d?.resultado).toBe('erro')
    expect(d?.mensagem).toBe('Falha ao copiar: I/O')
    expect(Number.isNaN(Date.parse(d!.quando))).toBe(false)
    expect(diagnosticoComProblema(d)).toBe(true)
  })

  it('"sem banco antigo" não apaga um resultado anterior', () => {
    registrarDiagnostico({ resultado: 'importado' })
    registrarDiagnostico({ resultado: 'sem-banco-antigo' })
    expect(lerDiagnostico()?.resultado).toBe('importado')
    expect(diagnosticoComProblema(lerDiagnostico())).toBe(false)
  })

  it('uma recuperação posterior substitui a falha', () => {
    registrarDiagnostico({ resultado: 'erro', mensagem: 'x' })
    registrarDiagnostico({ resultado: 'recuperado' })
    expect(diagnosticoComProblema(lerDiagnostico())).toBe(false)
  })
})
