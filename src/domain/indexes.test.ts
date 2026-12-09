import { describe, expect, it } from 'vitest'
import { bcbPatch, indexesStale, parseSgs } from './indexes'

describe('RF-28 — índices do Banco Central (SGS)', () => {
  it('lê o último ponto da série: % ao ano vira ppm e a data vira ISO', () => {
    expect(parseSgs([{ data: '08/12/2026', valor: '13.65' }])).toEqual({ ppm: 136_500, date: '2026-12-08' })
    expect(parseSgs([{ data: '01/09/2026', valor: '4.50' }, { data: '01/10/2026', valor: '4.63' }])).toEqual({ ppm: 46_300, date: '2026-10-01' })
  })

  it('resposta vazia, de erro ou fora do formato não vira índice', () => {
    expect(parseSgs([])).toBeNull()
    expect(parseSgs({ error: 'Not found' })).toBeNull()
    expect(parseSgs([{ data: '2026-12-08', valor: '13.65' }])).toBeNull()
    expect(parseSgs([{ data: '08/12/2026', valor: 'abc' }])).toBeNull()
  })

  it('atualiza só o que chegou; o índice que falhou mantém valor e data de referência', () => {
    const current = { indexes_ref: { selic: '2026-11-05', cdi: '2026-11-04', ipca: '2026-09-01' } }
    const patch = bcbPatch(current, { selic: { ppm: 137_500, date: '2026-12-09' }, cdi: { ppm: 136_500, date: '2026-12-08' } }, '2026-12-09')
    expect(patch).toEqual({
      indexes_source: 'bcb',
      indexes_fetched_on: '2026-12-09',
      selic_annual_ppm: 137_500,
      cdi_annual_ppm: 136_500,
      indexes_ref: { selic: '2026-12-09', cdi: '2026-12-08', ipca: '2026-09-01' },
    })
    expect(patch.ipca_annual_ppm).toBeUndefined()
  })

  it('atualiza uma vez por dia, e só quando o usuário escolheu o Banco Central', () => {
    expect(indexesStale({ indexes_source: 'bcb', indexes_fetched_on: '2026-12-08' }, '2026-12-09')).toBe(true)
    expect(indexesStale({ indexes_source: 'bcb', indexes_fetched_on: '2026-12-09' }, '2026-12-09')).toBe(false)
    expect(indexesStale({ indexes_source: 'manual', indexes_fetched_on: null }, '2026-12-09')).toBe(false)
  })
})
