import { useQueryClient } from '@tanstack/react-query'
import { differenceInCalendarDays, parseISO } from 'date-fns'
import { ArrowDownToLine, ArrowUpFromLine, Coins, Pencil, Plus, RefreshCw, Tag, Trash2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, Panel, Stat } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { todayIso } from '@/domain/dates'
import { formatRate, parseRate } from '@/domain/fx'
import { ASSET_CLASS_LABEL, cdiOver, fixedIncomeRate, formatQuantity, parseQuantity, returnRate } from '@/domain/investments'
import { formatMoney, money, parseAmount, toInputString } from '@/domain/money'
import { ASSET_CLASSES, type Asset, type AssetClass, type AssetTrade } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { usePortfolio } from '@/features/finance/usePortfolio'
import { cn } from '@/lib/utils'
import { fetchIbovespaChange, fetchPrices, supportsApi } from './quotes'
import { CAT } from '@/components/chart-tokens'

/** Fixed class → hue (categorical order from DESIGN.md; the 8th class wears the neutral gray). */
export const CLASS_COLOR: Record<AssetClass, string> = {
  fixed_income: CAT[1],
  stock: CAT[2],
  reit: CAT[3],
  etf: CAT[4],
  bdr: CAT[5],
  crypto: CAT[6],
  fund: CAT[7],
  international: CAT.other,
}

const pct = (r: number | null) => (r === null ? '—' : `${r >= 0 ? '+' : '−'}${Math.abs(r * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}%`)
const ppmToText = (ppm: number | null) => (ppm === null ? '' : (ppm / 10_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 }))
const invalidate = (c: ReturnType<typeof useQueryClient>) =>
  Promise.all([c.invalidateQueries({ queryKey: ['assets'] }), c.invalidateQueries({ queryKey: ['assetTrades'] }), c.invalidateQueries({ queryKey: ['transactions'] })])

function AssetForm({ initial, onDone }: { initial?: Asset; onDone: () => void }) {
  const f = useFinance()
  const client = useQueryClient()
  const [name, setName] = useState(initial?.name ?? '')
  const [ticker, setTicker] = useState(initial?.ticker ?? '')
  const [cls, setCls] = useState<AssetClass>(initial?.asset_class ?? 'fixed_income')
  const [currency, setCurrency] = useState(initial?.currency ?? 'BRL')
  const [broker, setBroker] = useState(initial?.broker_account_id ?? '')
  const [index, setIndex] = useState<'cdi' | 'pre' | 'ipca' | 'selic'>(initial?.fixed_index ?? 'cdi')
  const [rate, setRate] = useState(ppmToText(initial?.fixed_rate_ppm ?? null) || '100')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const fixed = cls === 'fixed_income'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Dê um nome, por exemplo "CDB Inter 110%".'
    const micros = parseRate(rate)
    if (fixed && micros === null) next.rate = 'Use um número, como 110 ou 12,5.'
    if (!fixed && cls !== 'fund' && !ticker.trim()) next.ticker = 'Informe o código, como PETR4, MXRF11 ou BTC.'
    setErrors(next)
    if (Object.keys(next).length) return
    const input = {
      name: name.trim(),
      ticker: ticker.trim().toUpperCase(),
      asset_class: cls,
      currency,
      broker_account_id: broker || null,
      fixed_index: fixed ? index : null,
      fixed_rate_ppm: fixed ? Math.round(micros! / 100) : null,
    }
    if (initial) await repositories.assets.update(initial.id, input)
    else await repositories.assets.create(input)
    await invalidate(client)
    toast.success(initial ? 'Investimento atualizado.' : 'Investimento criado. Agora registre o primeiro aporte.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Classe">
          {(p) => (
            <NativeSelect {...p} value={cls} onChange={(e) => setCls(e.target.value as AssetClass)} disabled={!!initial}>
              {ASSET_CLASSES.map((c) => (
                <option key={c} value={c}>
                  {ASSET_CLASS_LABEL[c]}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={currency} onChange={(e) => setCurrency(e.target.value)} disabled={!!initial}>
              {['BRL', 'USD', 'EUR'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder={fixed ? 'CDB Inter 110% CDI' : 'Petrobras PN'} autoFocus />}
      </Field>
      {!fixed && (
        <Field label="Código (ticker)" error={errors.ticker} hint={cls === 'crypto' ? 'BTC, ETH, SOL… cotação pela CoinGecko.' : 'Cotação pela brapi (precisa do token nas Configurações).'}>
          {(p) => <Input {...p} value={ticker} onChange={(e) => setTicker(e.target.value)} className="uppercase" spellCheck={false} />}
        </Field>
      )}
      {fixed && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Rende">
            {(p) => (
              <NativeSelect {...p} value={index} onChange={(e) => setIndex(e.target.value as typeof index)}>
                <option value="cdi">% do CDI (pós-fixado)</option>
                <option value="pre">% ao ano (prefixado)</option>
                <option value="ipca">IPCA + % ao ano</option>
                <option value="selic">Selic + % ao ano (Tesouro Selic)</option>
              </NativeSelect>
            )}
          </Field>
          <Field label={index === 'cdi' ? '% do CDI' : index === 'pre' ? '% ao ano' : index === 'selic' ? 'Selic + (% a.a.)' : 'IPCA + (% a.a.)'} error={errors.rate}>
            {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={rate} onChange={(e) => setRate(e.target.value)} />}
          </Field>
        </div>
      )}
      <Field label="Corretora / conta" hint="A conta usada por padrão ao aportar e resgatar.">
        {(p) => (
          <NativeSelect {...p} value={broker} onChange={(e) => setBroker(e.target.value)}>
            <option value="">Nenhuma</option>
            {f.activeAccounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Criar investimento'}</Button>
      </DialogFooter>
    </form>
  )
}

type TradeKind = AssetTrade['kind']

function TradeForm({ asset, kind, onDone }: { asset: Asset; kind: TradeKind; onDone: () => void }) {
  const f = useFinance()
  const client = useQueryClient()
  const market = asset.asset_class !== 'fixed_income' && asset.asset_class !== 'fund'
  const [date, setDate] = useState(todayIso())
  const [quantity, setQuantity] = useState('')
  const [amount, setAmount] = useState('')
  const [incomeType, setIncomeType] = useState<NonNullable<AssetTrade['income_type']>>(asset.asset_class === 'reit' ? 'reit_income' : asset.asset_class === 'fixed_income' ? 'interest' : 'dividend')
  const [moveAccount, setMoveAccount] = useState(!!asset.broker_account_id)
  const [account, setAccount] = useState(asset.broker_account_id ?? f.activeAccounts[0]?.id ?? '')
  const [errors, setErrors] = useState<Record<string, string>>({})
  const needsQty = market && kind !== 'income'

  async function submit(e: FormEvent) {
    e.preventDefault()
    const next: Record<string, string> = {}
    const parsed = parseAmount(amount, asset.currency)
    const qty = needsQty ? parseQuantity(quantity) : 0
    if (!parsed || parsed.amountMinor <= 0) next.amount = 'Informe o valor total, como 1.000,00.'
    if (needsQty && (!qty || qty <= 0)) next.quantity = 'Informe a quantidade, como 10 ou 0,0025.'
    if (moveAccount && !account) next.account = 'Escolha a conta.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const trade = await repositories.assetTrades.create({
      asset_id: asset.id,
      kind,
      date,
      quantity_e8: qty ?? 0,
      amount_minor: parsed.amountMinor,
      income_type: kind === 'income' ? incomeType : null,
    })
    if (moveAccount) {
      const label = kind === 'buy' ? 'Aporte' : kind === 'sell' ? 'Resgate' : 'Provento'
      const rendimentos = f.categories.find((c) => c.kind === 'income' && c.name === 'Rendimentos')
      await repositories.transactions.create({
        kind: kind === 'income' ? 'income' : 'transfer',
        status: 'done',
        date,
        description: `${label} · ${asset.name}`,
        amount_minor: parsed.amountMinor,
        currency: asset.currency,
        account_id: kind === 'sell' ? null : account,
        to_account_id: kind === 'sell' ? account : null,
        category_id: kind === 'income' ? (rendimentos?.id ?? null) : null,
        asset_trade_id: trade.id,
      })
    }
    await invalidate(client)
    toast.success(kind === 'buy' ? 'Aporte registrado.' : kind === 'sell' ? 'Resgate registrado.' : 'Provento registrado.')
    onDone()
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Data">{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        {kind === 'income' && (
          <Field label="Tipo">
            {(p) => (
              <NativeSelect {...p} value={incomeType} onChange={(e) => setIncomeType(e.target.value as typeof incomeType)}>
                <option value="dividend">Dividendos</option>
                <option value="jcp">JCP</option>
                <option value="reit_income">Rendimento de FII</option>
                <option value="interest">Juros</option>
              </NativeSelect>
            )}
          </Field>
        )}
        {needsQty && (
          <Field label="Quantidade" error={errors.quantity}>
            {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={quantity} onChange={(e) => setQuantity(e.target.value)} />}
          </Field>
        )}
      </div>
      <Field label={`Valor total${asset.currency !== 'BRL' ? ` (${asset.currency})` : ''}`} error={errors.amount} hint={kind === 'sell' ? 'Quanto você recebeu, já descontadas as taxas.' : undefined}>
        {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0,00" />}
      </Field>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={moveAccount} onChange={(e) => setMoveAccount(e.target.checked)} />
        {kind === 'buy' ? 'Tirar o dinheiro de uma conta' : 'Colocar o dinheiro numa conta'}
      </label>
      {moveAccount && (
        <Field label="Conta" error={errors.account}>
          {(p) => (
            <NativeSelect {...p} value={account} onChange={(e) => setAccount(e.target.value)}>
              <option value="">Escolha</option>
              {f.activeAccounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">Registrar</Button>
      </DialogFooter>
    </form>
  )
}

function PriceForm({ asset, onDone }: { asset: Asset; onDone: () => void }) {
  const client = useQueryClient()
  const [price, setPrice] = useState(asset.price_micros ? toInputString(money(Math.round(asset.price_micros / 10_000), asset.currency)) : '')
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    const micros = parseRate(price)
    if (!micros) return setError('Informe o preço de uma unidade, como 38,52.')
    await repositories.assets.update(asset.id, { price_micros: micros, price_date: todayIso(), price_source: 'manual' })
    await invalidate(client)
    onDone()
  }
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label={`Preço de 1 ${asset.ticker || 'unidade'} (${asset.currency})`} error={error}>
        {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={price} onChange={(e) => setPrice(e.target.value)} autoFocus />}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">Salvar preço</Button>
      </DialogFooter>
    </form>
  )
}

type Modal = { type: 'asset'; asset?: Asset } | { type: 'trade'; asset: Asset; kind: TradeKind } | { type: 'price'; asset: Asset } | null

/** Portfolio (RF-11..13, RF-27..30). */
export function InvestmentsPage() {
  const f = useFinance()
  const pf = usePortfolio()
  const client = useQueryClient()
  const [modal, setModal] = useState<Modal>(null)
  const [refreshing, setRefreshing] = useState(false)
  const [ibov, setIbov] = useState<{ rate: number; from: string } | null | 'loading'>(null)
  const idx = { cdi_annual_ppm: f.settings.cdi_annual_ppm, ipca_annual_ppm: f.settings.ipca_annual_ppm, selic_annual_ppm: f.settings.selic_annual_ppm }

  const cost = pf.positions.reduce((s, p) => s + p.invested_brl, 0)
  const income = pf.positions.reduce((s, p) => s + (f.toBrl(p.income_minor, p.asset.currency) ?? 0), 0)
  const realized = pf.positions.reduce((s, p) => s + (f.toBrl(p.realized_minor, p.asset.currency) ?? 0), 0)
  const gain = pf.investedBrl + income + realized - cost
  const totalRate = cost > 0 ? gain / cost : null
  const firstDate = pf.trades.map((t) => t.date).sort()[0]
  const days = firstDate ? differenceInCalendarDays(parseISO(f.today), parseISO(firstDate)) : 0
  const cdi = firstDate ? cdiOver(days, idx) : null

  const byClass = ASSET_CLASSES.map((c) => ({ c, value: pf.positions.filter((p) => p.asset.asset_class === c).reduce((s, p) => s + p.current_brl, 0) })).filter((x) => x.value > 0)

  useEffect(() => {
    if (!firstDate || !f.settings.brapi_token) return
    let alive = true
    setIbov('loading')
    fetchIbovespaChange(firstDate, f.settings.brapi_token).then((r) => alive && setIbov(r))
    return () => {
      alive = false
    }
  }, [firstDate, f.settings.brapi_token])

  async function refresh() {
    setRefreshing(true)
    try {
      const { found, failed } = await fetchPrices(pf.assets.filter((a) => !a.archived && supportsApi(a)), f.settings.brapi_token)
      for (const [id, micros] of found) await repositories.assets.update(id, { price_micros: micros, price_date: todayIso(), price_source: 'api' })
      await invalidate(client)
      if (found.size) toast.success(`${found.size} cotações atualizadas.`)
      if (failed.length)
        toast.error(`Sem cotação para ${failed.join(', ')}.${!f.settings.brapi_token ? ' Ações e FIIs precisam do token da brapi nas Configurações.' : ''} Atualize o preço à mão.`)
    } finally {
      setRefreshing(false)
    }
  }

  async function removeAsset(a: Asset) {
    const trades = pf.trades.filter((t) => t.asset_id === a.id)
    const linked = f.transactions.filter((t) => t.asset_trade_id && trades.some((tr) => tr.id === t.asset_trade_id))
    await repositories.transactions.removeMany(linked.map((t) => t.id))
    await repositories.assetTrades.removeMany(trades.map((t) => t.id))
    await repositories.assets.remove(a.id)
    await invalidate(client)
    toast.success(`${a.name} excluído com seu histórico.`)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Investimentos"
        description="Valor atual, rentabilidade e alocação. Renda fixa rende pelo CDI e IPCA das Configurações; ações, FIIs e cripto pela última cotação."
        actions={
          <>
            {pf.assets.some(supportsApi) && (
              <Button variant="outline" onClick={refresh} disabled={refreshing}>
                <RefreshCw aria-hidden className={refreshing ? 'animate-spin motion-reduce:animate-none' : undefined} /> Atualizar cotações
              </Button>
            )}
            <Button onClick={() => setModal({ type: 'asset' })}>
              <Plus aria-hidden /> Novo investimento
            </Button>
          </>
        }
      />

      {pf.ready && pf.positions.length === 0 ? (
        <EmptyState
          title="Nenhum investimento ainda"
          action={
            <Button onClick={() => setModal({ type: 'asset' })}>
              <Plus aria-hidden /> Cadastrar investimento
            </Button>
          }
        >
          Cadastre CDBs, Tesouro, ações, FIIs, ETFs, BDRs, cripto e fundos. Cada aporte, resgate e provento fica registrado, e a rentabilidade é comparada com o CDI.
        </EmptyState>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Valor atual">
              <Amount minor={pf.investedBrl} />
            </Stat>
            <Stat label="Aplicado (custo)">
              <Amount minor={cost} />
            </Stat>
            <Stat label="Resultado" foot={`${pct(totalRate)} sobre o aplicado`}>
              <Amount minor={gain} signed={gain >= 0 ? 'income' : 'expense'} />
            </Stat>
            <Stat label="Proventos recebidos">
              <Amount minor={income} />
            </Stat>
          </div>

          <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
            <Panel title="Alocação por classe" className="xl:col-span-2">
              <div className="flex h-3 overflow-hidden rounded-full" aria-hidden>
                {byClass.map((x, i) => (
                  <span key={x.c} style={{ width: `${(x.value / pf.investedBrl) * 100}%`, background: CLASS_COLOR[x.c], marginLeft: i ? 2 : 0 }} />
                ))}
              </div>
              <table className="mt-4 w-full text-sm">
                <caption className="sr-only">Alocação da carteira por classe</caption>
                <tbody>
                  {byClass.map((x) => (
                    <tr key={x.c} className="border-b last:border-0">
                      <td className="py-2">
                        <span className="flex items-center gap-2">
                          <span aria-hidden className="size-2.5 rounded-sm" style={{ background: CLASS_COLOR[x.c] }} />
                          {ASSET_CLASS_LABEL[x.c]}
                        </span>
                      </td>
                      <td className="tabular py-2 text-right text-muted-foreground">{Math.round((x.value / pf.investedBrl) * 1000) / 10}%</td>
                      <td className="py-2 text-right">
                        <Amount minor={x.value} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </Panel>
            <Panel title="Comparação no mesmo período">
              <p className="mb-3 text-sm text-muted-foreground">
                Desde o primeiro aporte{firstDate ? ` (${firstDate.split('-').reverse().join('/')}, ${days} dias)` : ''}.
              </p>
              <dl className="flex flex-col gap-2 text-sm">
                <div className="flex justify-between">
                  <dt className="font-medium">Sua carteira</dt>
                  <dd className="tabular font-semibold">{pct(totalRate)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>CDI ({ppmToText(f.settings.cdi_annual_ppm)}% a.a.)</dt>
                  <dd className="tabular">{pct(cdi)}</dd>
                </div>
                <div className="flex justify-between">
                  <dt>Ibovespa</dt>
                  <dd className="tabular">
                    {ibov === 'loading' ? 'buscando…' : ibov ? pct(ibov.rate) : '—'}
                  </dd>
                </div>
              </dl>
              {!f.settings.brapi_token && (
                <p className="mt-3 text-xs text-muted-foreground">
                  Para o Ibovespa, informe o token da brapi em{' '}
                  <Link to="/configuracoes#indices" className="text-primary underline">
                    Configurações
                  </Link>
                  .
                </p>
              )}
              {totalRate !== null && cdi !== null && (
                <p className="mt-3 border-t pt-3 text-sm">
                  {totalRate >= cdi ? 'Acima' : 'Abaixo'} do CDI por {pct(Math.abs(totalRate - cdi)).replace(/^[+−]/, '')}.
                </p>
              )}
              <p className="mt-2 text-xs text-muted-foreground">Rentabilidade simples sobre o valor aplicado, com proventos e vendas.</p>
            </Panel>
          </div>

          <Panel title="Seus investimentos" padded={false}>
            <div className="relative overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Posição de cada investimento</caption>
                <thead className="text-left text-muted-foreground">
                  <tr className="border-b">
                    <th className="min-w-56 px-5 py-3 font-medium">Investimento</th>
                    <th className="px-3 py-3 text-right font-medium">Quantidade</th>
                    <th className="px-3 py-3 text-right font-medium">Aplicado</th>
                    <th className="px-3 py-3 text-right font-medium">Atual</th>
                    <th className="px-3 py-3 text-right font-medium">Rentab.</th>
                    <th className="px-5 py-3">
                      <span className="sr-only">Ações</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pf.positions.map((p) => {
                    const a = p.asset
                    const r = returnRate(p)
                    const fixed = a.asset_class === 'fixed_income'
                    return (
                      <tr key={a.id} className="border-b last:border-0">
                        <td className="px-5 py-3">
                          <span className="flex items-center gap-2">
                            <span aria-hidden className="size-2.5 shrink-0 rounded-sm" style={{ background: CLASS_COLOR[a.asset_class] }} />
                            <span className="font-medium">{a.name}</span>
                          </span>
                          <span className="block pl-[18px] text-xs text-muted-foreground">
                            {ASSET_CLASS_LABEL[a.asset_class]}
                            {a.ticker && ` · ${a.ticker}`}
                            {fixed &&
                              ` · ${a.fixed_index === 'cdi' ? `${ppmToText(a.fixed_rate_ppm)}% do CDI` : a.fixed_index === 'pre' ? `${ppmToText(a.fixed_rate_ppm)}% a.a.` : a.fixed_index === 'selic' ? `Selic + ${ppmToText(a.fixed_rate_ppm)}%` : `IPCA + ${ppmToText(a.fixed_rate_ppm)}%`} (≈ ${(fixedIncomeRate(a, idx) * 100).toLocaleString('pt-BR', { maximumFractionDigits: 2 })}% a.a.)`}
                            {!fixed && a.price_micros !== null && ` · ${formatMoney(money(Math.round(a.price_micros / 10_000), a.currency))} em ${a.price_date?.split('-').reverse().slice(0, 2).join('/')}`}
                            {!fixed && a.price_micros === null && a.asset_class !== 'fund' && ' · sem cotação (valor = aplicado)'}
                          </span>
                        </td>
                        <td className="tabular px-3 py-3 text-right">{fixed ? '—' : formatQuantity(p.quantity_e8)}</td>
                        <td className="px-3 py-3 text-right">
                          <Amount minor={p.invested_minor} currency={a.currency} />
                        </td>
                        <td className="px-3 py-3 text-right font-medium">
                          <Amount minor={p.current_minor} currency={a.currency} />
                        </td>
                        <td className={cn('tabular px-3 py-3 text-right', r !== null && r < 0 && 'text-negative', r !== null && r > 0 && 'text-positive')}>{pct(r)}</td>
                        <td className="px-5 py-3">
                          <span className="flex justify-end">
                            <Button variant="ghost" size="icon" aria-label={`Aportar em ${a.name}`} title="Aporte" onClick={() => setModal({ type: 'trade', asset: a, kind: 'buy' })}>
                              <ArrowDownToLine />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={`Resgatar ou vender ${a.name}`} title="Resgate / venda" onClick={() => setModal({ type: 'trade', asset: a, kind: 'sell' })}>
                              <ArrowUpFromLine />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={`Registrar provento de ${a.name}`} title="Provento" onClick={() => setModal({ type: 'trade', asset: a, kind: 'income' })}>
                              <Coins />
                            </Button>
                            {!fixed && (
                              <Button variant="ghost" size="icon" aria-label={`Atualizar preço de ${a.name}`} title="Preço manual" onClick={() => setModal({ type: 'price', asset: a })}>
                                <Tag />
                              </Button>
                            )}
                            <Button variant="ghost" size="icon" aria-label={`Editar ${a.name}`} onClick={() => setModal({ type: 'asset', asset: a })}>
                              <Pencil />
                            </Button>
                            <Button variant="ghost" size="icon" aria-label={`Excluir ${a.name}`} onClick={() => removeAsset(a)}>
                              <Trash2 />
                            </Button>
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </Panel>
        </>
      )}

      <Dialog open={modal !== null} onOpenChange={(o) => !o && setModal(null)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-md">
          {modal?.type === 'asset' && (
            <>
              <DialogHeader>
                <DialogTitle>{modal.asset ? 'Editar investimento' : 'Novo investimento'}</DialogTitle>
                <DialogDescription>O valor entra depois, no primeiro aporte.</DialogDescription>
              </DialogHeader>
              <AssetForm initial={modal.asset} onDone={() => setModal(null)} />
            </>
          )}
          {modal?.type === 'trade' && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {modal.kind === 'buy' ? 'Aporte' : modal.kind === 'sell' ? 'Resgate ou venda' : 'Provento'} · {modal.asset.name}
                </DialogTitle>
                <DialogDescription>
                  {modal.kind === 'income' ? 'Dividendos, JCP, rendimentos de FII ou juros recebidos.' : 'Valores na moeda do investimento.'}
                </DialogDescription>
              </DialogHeader>
              <TradeForm asset={modal.asset} kind={modal.kind} onDone={() => setModal(null)} />
            </>
          )}
          {modal?.type === 'price' && (
            <>
              <DialogHeader>
                <DialogTitle>Preço de {modal.asset.name}</DialogTitle>
                <DialogDescription>Use quando a cotação automática não estiver disponível. Última: {modal.asset.price_micros ? formatRate(modal.asset.price_micros) : 'nenhuma'}.</DialogDescription>
              </DialogHeader>
              <PriceForm asset={modal.asset} onDone={() => setModal(null)} />
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
