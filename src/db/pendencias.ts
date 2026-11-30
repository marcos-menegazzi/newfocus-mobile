/**
 * Dados que só existem no aparelho (ainda não enviados ao servidor). Mesmo critério no app
 * antigo e no novo: vale para o banco atual e para o banco do app Cordova.
 */
export const PENDENCIAS = [
  {
    motivo: 'Clientes pendentes de sincronização',
    de: "FROM clifor WHERE enviado IS NULL OR enviado <> 'S'",
  },
  {
    motivo: 'Pedidos abertos ou pendentes de sincronização',
    de: "FROM ped WHERE status IN ('F', 'A')",
  },
  {
    motivo: 'Visitas pendentes de sincronização',
    de: "FROM visitas WHERE sincronizada IS NULL OR sincronizada <> 'S'",
  },
] as const

/** Uma consulta de contagem por pendência, na ordem de `PENDENCIAS`. */
export const CONTAGEM_PENDENCIAS = PENDENCIAS.map((p) => `SELECT COUNT(*) ${p.de}`)
