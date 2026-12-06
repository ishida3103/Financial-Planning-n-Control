import { useQueryClient } from '@tanstack/react-query'
import { RefreshCw, Trash2 } from 'lucide-react'
import { useState, type FormEvent, type ReactNode } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { useCollection } from '@/data/hooks'
import { todayIso } from '@/domain/dates'
import { formatRate, MICROS, parseRate } from '@/domain/fx'
import { useFinance } from '@/features/finance/useFinance'

const CURRENCIES = ['USD', 'EUR', 'GBP', 'ARS', 'CLP', 'JPY']

/** ppm of a fraction (10,65% → 106_500) ↔ "10,65" */
const pctToText = (ppm: number) => (ppm / 10_000).toLocaleString('pt-BR', { maximumFractionDigits: 2 })
const textToPpm = (t: string) => {
  const m = parseRate(t)
  return m === null ? null : Math.round(m / 100)
}

export function FxSection({ Section }: { Section: (p: { id: string; title: string; description: string; children: ReactNode }) => ReactNode }) {
  const { data: rates = [] } = useCollection('fxRates')
  const f = useFinance()
  const client = useQueryClient()
  const [currency, setCurrency] = useState('USD')
  const [value, setValue] = useState('')
  const [date, setDate] = useState(todayIso())
  const [error, setError] = useState('')
  const [fetching, setFetching] = useState(false)

  const latest = CURRENCIES.map((c) => ({ currency: c, rate: [...rates].filter((r) => r.currency === c).sort((a, b) => b.date.localeCompare(a.date))[0] })).filter(
    (x) => x.rate,
  )

  async function save(e: FormEvent) {
    e.preventDefault()
    const micros = parseRate(value)
    if (!micros) return setError('Informe quanto vale 1 unidade em reais, como 5,4321.')
    setError('')
    const same = rates.find((r) => r.currency === currency && r.date === date)
    if (same) await repositories.fxRates.update(same.id, { brl_micros: micros, source: 'manual' })
    else await repositories.fxRates.create({ currency, date, brl_micros: micros, source: 'manual' })
    await client.invalidateQueries({ queryKey: ['fxRates'] })
    setValue('')
    toast.success(`Cotação do ${currency} salva.`)
  }

  async function fetchRates() {
    setFetching(true)
    try {
      const pairs = CURRENCIES.map((c) => `${c}-BRL`).join(',')
      const res = await fetch(`https://economia.awesomeapi.com.br/json/last/${pairs}`)
      if (!res.ok) throw new Error()
      const body = (await res.json()) as Record<string, { code: string; bid: string }>
      const today = todayIso()
      for (const q of Object.values(body)) {
        const micros = Math.round(Number(q.bid) * MICROS)
        if (!micros) continue
        const same = rates.find((r) => r.currency === q.code && r.date === today)
        if (same) await repositories.fxRates.update(same.id, { brl_micros: micros, source: 'api' })
        else await repositories.fxRates.create({ currency: q.code, date: today, brl_micros: micros, source: 'api' })
      }
      await client.invalidateQueries({ queryKey: ['fxRates'] })
      toast.success('Cotações de hoje atualizadas.')
    } catch {
      toast.error('Não foi possível buscar agora. Sem internet? Informe a cotação à mão.')
    } finally {
      setFetching(false)
    }
  }

  return (
    <Section
      id="cotacoes"
      title="Cotações de moedas"
      description="Valores em outras moedas são convertidos para reais pela cotação mais recente até a data do lançamento."
    >
      {f.missingRates.length > 0 && (
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950">
          Falta cotação para {f.missingRates.join(', ')}: estes saldos ficam fora do total em reais.
        </p>
      )}
      {latest.length > 0 && (
        <ul className="mb-4 divide-y rounded-lg border">
          {latest.map(({ currency: c, rate }) => (
            <li key={c} className="flex items-center gap-3 px-4 py-2 text-sm">
              <span className="w-12 font-medium">{c}</span>
              <span className="tabular flex-1">R$ {formatRate(rate!.brl_micros)}</span>
              <span className="text-muted-foreground">
                {rate!.date.split('-').reverse().join('/')} · {rate!.source === 'api' ? 'buscada' : 'manual'}
              </span>
              <Button
                variant="ghost"
                size="icon"
                aria-label={`Excluir cotação do ${c}`}
                onClick={async () => {
                  await repositories.fxRates.remove(rate!.id)
                  await client.invalidateQueries({ queryKey: ['fxRates'] })
                }}
              >
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={save} className="grid gap-3 sm:grid-cols-[7rem_1fr_10rem_auto] sm:items-end" noValidate>
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="1 unidade em R$" error={error}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={value} onChange={(e) => setValue(e.target.value)} placeholder="5,4321" />}
        </Field>
        <Field label="Data">{(p) => <Input {...p} type="date" value={date} onChange={(e) => setDate(e.target.value)} />}</Field>
        <Button type="submit" variant="outline">
          Salvar
        </Button>
      </form>
      <Button variant="ghost" className="mt-3" onClick={fetchRates} disabled={fetching}>
        <RefreshCw aria-hidden className={fetching ? 'animate-spin motion-reduce:animate-none' : undefined} />
        Buscar cotações de hoje
      </Button>
      <p className="mt-1 text-xs text-muted-foreground">Consulta pública na AwesomeAPI; nenhum dado seu é enviado.</p>
    </Section>
  )
}

export function IndexesSection({ Section }: { Section: (p: { id: string; title: string; description: string; children: ReactNode }) => ReactNode }) {
  const f = useFinance()
  const client = useQueryClient()
  const [cdi, setCdi] = useState(pctToText(f.settings.cdi_annual_ppm))
  const [ipca, setIpca] = useState(pctToText(f.settings.ipca_annual_ppm))
  const [token, setToken] = useState(f.settings.brapi_token)
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function save(e: FormEvent) {
    e.preventDefault()
    const c = textToPpm(cdi)
    const i = textToPpm(ipca)
    const next: Record<string, string> = {}
    if (c === null) next.cdi = 'Use um percentual como 10,65.'
    if (i === null) next.ipca = 'Use um percentual como 4,5.'
    setErrors(next)
    if (c === null || i === null) return
    const patch = { cdi_annual_ppm: c, ipca_annual_ppm: i, brapi_token: token.trim() }
    if (f.settingsRow) await repositories.settings.update(f.settingsRow.id, patch)
    else await repositories.settings.create(patch)
    await client.invalidateQueries({ queryKey: ['settings'] })
    toast.success('Índices salvos.')
  }

  return (
    <Section
      id="indices"
      title="Índices e cotações de ativos"
      description="Usados para estimar a renda fixa (CDI, IPCA) e atualizar preços de ações e FIIs."
    >
      <form onSubmit={save} className="grid gap-4 sm:max-w-lg" noValidate>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CDI ao ano (%)" error={errors.cdi}>
            {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={cdi} onChange={(e) => setCdi(e.target.value)} />}
          </Field>
          <Field label="IPCA ao ano (%)" error={errors.ipca}>
            {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={ipca} onChange={(e) => setIpca(e.target.value)} />}
          </Field>
        </div>
        <Field label="Token da brapi (opcional)" hint="Grátis em brapi.dev. Sem ele, os preços de ações e FIIs são informados à mão.">
          {(p) => <Input {...p} value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} />}
        </Field>
        <Button type="submit" className="justify-self-start">
          Salvar índices
        </Button>
      </form>
    </Section>
  )
}
