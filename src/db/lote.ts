export interface Comando {
  statement: string
  values: unknown[]
}

// Limita o JSON que atravessa a bridge numa só chamada.
export const LOTE_MAX = 2000

/** Bancos nativos não aceitam `undefined`: vira NULL. */
export function semUndefined(values: unknown[]): unknown[] {
  return values.map((v) => (v === undefined ? null : v))
}
