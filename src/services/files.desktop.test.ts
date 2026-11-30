import { beforeEach, expect, it, vi } from 'vitest'

vi.mock('../platform', () => ({ ehDesktop: () => true }))
const arquivos = vi.hoisted(() => ({ abrirUrlExterna: vi.fn(), apagarPdfsLocais: vi.fn() }))
vi.mock('../platform/arquivos', () => arquivos)
const ordem: string[] = []
vi.mock('../db/connection', () => ({ resetDb: vi.fn(async () => void ordem.push('resetDb')) }))
const fsCapacitor = vi.hoisted(() => ({ readdir: vi.fn(), deleteFile: vi.fn() }))
vi.mock('@capacitor/filesystem', () => ({ Filesystem: fsCapacitor, Directory: { Data: 'DATA' } }))

import { openPdf } from './files'
import { limparAparelho } from './sair'

beforeEach(() => {
  ordem.length = 0
  arquivos.abrirUrlExterna.mockReset().mockResolvedValue(undefined)
  arquivos.apagarPdfsLocais.mockReset().mockImplementation(async () => void ordem.push('apagarPdfs'))
})

it('no desktop o PDF do servidor abre no navegador padrão', async () => {
  const open = vi.spyOn(window, 'open').mockReturnValue(null)
  await openPdf('https://srv/x/danfe.pdf')
  expect(arquivos.abrirUrlExterna).toHaveBeenCalledWith('https://srv/x/danfe.pdf')
  expect(open).not.toHaveBeenCalled()
})

it('ao sair da conta no desktop apaga o banco e depois os PDFs locais', async () => {
  await limparAparelho()
  expect(ordem).toEqual(['resetDb', 'apagarPdfs'])
  expect(fsCapacitor.readdir).not.toHaveBeenCalled()
})
