import { query, resetDb } from '../db/connection'
import { PENDENCIAS } from '../db/pendencias'

/** Motivo que impede apagar os dados do aparelho, ou null. */
export async function pendenciasRestauracao(): Promise<string | null> {
  for (const p of PENDENCIAS) {
    if ((await query(`SELECT 1 ${p.de} LIMIT 1`)).length > 0) return `${p.motivo}, impossível restaurar.`
  }
  return null
}

/** Apaga todos os dados do aparelho e recria o banco vazio. O usuário precisa entrar de novo. */
export async function restaurar(senha: string): Promise<void> {
  const [u] = await query<{ senha: string }>('SELECT senha FROM usuario')
  if (!u || String(u.senha).toUpperCase() !== senha.trim().toUpperCase()) throw new Error('Senha incorreta.')
  const pendencia = await pendenciasRestauracao()
  if (pendencia) throw new Error(pendencia)
  await resetDb()
}
