import { describe, expect, it } from 'vitest'
import { guessMapping, isPossibleDuplicate, mapRows, parseCsv, parseLooseAmount, parseOfx, suggestCategory } from './import'
import { compound, fixedIncomeRate, parseQuantity, position, QTY, returnRate } from './investments'
import { project, scenarioDeltas } from './projection'
import type { Asset, AssetTrade } from './schemas'

describe('RF-17 / RF-32 / RF-33 — projeção e cenários', () => {
  const months = ['2027-01', '2027-02', '2027-03', '2027-04', '2027-05', '2027-06', '2027-07'].map((month) => ({
    month,
    income: 1_000_000,
    committed: 600_000,
    budget: 700_000,
  }))
  it('gasto do mês é o maior entre orçamento e compromissos', () => {
    const p = project(100_000, months)
    expect(p[0].expense).toBe(700_000)
    expect(p[0].balance).toBe(400_000)
    expect(p.at(-1)!.balance).toBe(100_000 + 7 * 300_000)
  })
  it('compra de R$ 1.200 em 6x tira R$ 200 de cada um dos 6 meses seguintes', () => {
    const deltas = scenarioDeltas([{ type: 'wish', item_id: 'x', start_month: '2027-02', installments: 6 }], () => 120_000)
    const base = project(0, months)
    const sim = project(0, months, deltas)
    expect(sim.map((m, i) => m.net - base[i].net)).toEqual([0, -20_000, -20_000, -20_000, -20_000, -20_000, -20_000])
  })
  it('aumento de renda por 3 meses', () => {
    const deltas = scenarioDeltas(
      [{ type: 'change', description: 'Aumento', monthly_delta_minor: 50_000, start_month: '2027-01', months: 3 }],
      () => null,
    )
    expect([...deltas.values()]).toEqual([50_000, 50_000, 50_000])
  })
})

describe('RF-56 / RF-57 — importação', () => {
  it('lê OFX em SGML', () => {
    const ofx = `OFXHEADER:100\n<OFX><BANKTRANLIST>\n<STMTTRN>\n<TRNTYPE>DEBIT\n<DTPOSTED>20261212000000[-3:BRT]\n<TRNAMT>-80.00\n<FITID>abc1\n<MEMO>Padaria Real\n</STMTTRN>\n<STMTTRN><TRNTYPE>CREDIT<DTPOSTED>20261205<TRNAMT>9800.00<FITID>abc2<NAME>Salário</STMTTRN></BANKTRANLIST></OFX>`
    expect(parseOfx(ofx)).toEqual([
      { external_id: 'abc1', date: '2026-12-12', description: 'Padaria Real', amount_minor: -8_000 },
      { external_id: 'abc2', date: '2026-12-05', description: 'Salário', amount_minor: 980_000 },
    ])
  })
  it('lê CSV com ponto e vírgula, aspas e BOM, e aplica o mapeamento', () => {
    const csv = '﻿Data;Descrição;Valor\n12/12/2026;"Padaria; Real";-80,00\n05/12/2026;Salário;9.800,00\nxx;erro;1'
    const { headers, rows } = parseCsv(csv)
    expect(headers).toEqual(['Data', 'Descrição', 'Valor'])
    const mapping = { ...guessMapping(headers), date_format: 'dd/MM/yyyy' as const, invert_sign: false }
    expect(mapping.date_column).toBe('Data')
    const { lines, errors } = mapRows(headers, rows, mapping)
    expect(lines.map((l) => [l.date, l.description, l.amount_minor])).toEqual([
      ['2026-12-12', 'Padaria; Real', -8_000],
      ['2026-12-05', 'Salário', 980_000],
    ])
    expect(errors).toEqual([4])
  })
  it('entende formatos de valor variados', () => {
    expect(parseLooseAmount('1.234,56')).toBe(123_456)
    expect(parseLooseAmount('-1234.56')).toBe(-123_456)
    expect(parseLooseAmount('R$ (12,30)')).toBe(-1_230)
    expect(parseLooseAmount('1,234.56')).toBe(123_456)
    expect(parseLooseAmount('')).toBeNull()
  })
  it('gasto manual de R$ 80 no dia 12 marca a linha importada como duplicada', () => {
    const existing = [{ date: '2026-12-12', amount_minor: 8_000, kind: 'expense', import_id: null }]
    expect(isPossibleDuplicate({ external_id: 'z', date: '2026-12-12', description: 'x', amount_minor: -8_000 }, existing)).toBe(true)
    expect(isPossibleDuplicate({ external_id: 'z', date: '2026-12-20', description: 'x', amount_minor: -8_000 }, existing)).toBe(false)
    expect(isPossibleDuplicate({ external_id: 'z', date: '2026-12-12', description: 'x', amount_minor: 8_000 }, existing)).toBe(false)
  })
  it('sugere a categoria pelo histórico', () => {
    const history = [
      { description: 'PADARIA REAL LTDA', category_id: 'mercado' },
      { description: 'Uber *Trip', category_id: 'transporte' },
      { description: 'Uber *Trip 2', category_id: 'transporte' },
    ]
    expect(suggestCategory('Compra cartão - Padaria Real 12/12', history)).toBe('mercado')
    expect(suggestCategory('UBER TRIP', history)).toBe('transporte')
    expect(suggestCategory('Loja nova', history)).toBeNull()
  })
})

describe('RF-13 / RF-28 — investimentos', () => {
  const idx = { cdi_annual_ppm: 100_000, ipca_annual_ppm: 40_000, selic_annual_ppm: 105_000 }
  const asset = (over: Partial<Asset>): Asset => ({
    id: 'a',
    owner_id: 'o',
    created_at: '',
    updated_at: '',
    name: 'x',
    ticker: '',
    asset_class: 'stock',
    currency: 'BRL',
    broker_account_id: null,
    fixed_index: null,
    fixed_rate_ppm: null,
    price_micros: null,
    price_date: null,
    price_source: null,
    archived: false,
    ...over,
  })
  const trade = (over: Partial<AssetTrade>): AssetTrade => ({
    id: crypto.randomUUID(),
    owner_id: 'o',
    created_at: '',
    updated_at: '',
    asset_id: 'a',
    kind: 'buy',
    date: '2026-01-02',
    quantity_e8: 0,
    amount_minor: 0,
    income_type: null,
    ...over,
  })
  it('ação: preço médio, venda parcial, proventos e rentabilidade', () => {
    const a = asset({ price_micros: 30 * 100 * 10_000 })
    const trades = [
      trade({ quantity_e8: 100 * QTY, amount_minor: 200_000 }),
      trade({ kind: 'sell', date: '2026-06-01', quantity_e8: 50 * QTY, amount_minor: 125_000 }),
      trade({ kind: 'income', date: '2026-07-01', amount_minor: 5_000, income_type: 'dividend' }),
    ]
    const p = position(a, trades, '2026-12-06', idx)
    expect(p.quantity_e8).toBe(50 * QTY)
    expect(p.invested_minor).toBe(100_000)
    expect(p.current_minor).toBe(150_000)
    expect(p.realized_minor).toBe(25_000)
    expect(returnRate(p)).toBeCloseTo(0.8)
  })
  it('renda fixa: 100% do CDI a 10% a.a. rende ~10% em um ano', () => {
    const a = asset({ asset_class: 'fixed_income', fixed_index: 'cdi', fixed_rate_ppm: 1_000_000 })
    const p = position(a, [trade({ amount_minor: 1_000_000, date: '2026-01-01' })], '2027-01-01', idx)
    expect(p.current_minor).toBe(1_100_000)
    expect(fixedIncomeRate({ fixed_index: 'ipca', fixed_rate_ppm: 60_000 }, idx)).toBeCloseTo(0.1024)
    expect(fixedIncomeRate({ fixed_index: 'selic', fixed_rate_ppm: 1_000 }, idx)).toBeCloseTo(0.1061) // Tesouro Selic: (1,105 × 1,001) − 1
    expect(compound(1_000_000, 0.12, 0)).toBe(1_000_000)
  })
  it('lê quantidade fracionária', () => {
    expect(parseQuantity('0,00012345')).toBe(12_345)
    expect(parseQuantity('1.000')).toBe(1_000 * QTY)
    expect(parseQuantity('abc')).toBeNull()
  })
})
