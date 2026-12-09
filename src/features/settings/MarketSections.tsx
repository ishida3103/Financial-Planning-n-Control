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
import { bcbPatch, type IndexKey } from '@/domain/indexes'
import type { Settings } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { shortDate } from '@/lib/format'
import { cn } from '@/lib/utils'
import { format, parseISO } from 'date-fns'
import { ptBR } from 'date-fns/locale'
import { fetchBcbIndexes } from './bcb'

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
        <p className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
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

const INDEX_NAME: Record<IndexKey, string> = { selic: 'Selic', cdi: 'CDI', ipca: 'IPCA' }
const refLabel = (key: IndexKey, date: string) => (key === 'ipca' ? `${format(parseISO(date), 'MMM/yy', { locale: ptBR })} (12 meses)` : shortDate(date))

export function IndexesSection({ Section }: { Section: (p: { id: string; title: string; description: string; children: ReactNode }) => ReactNode }) {
  const f = useFinance()
  // Remount the form when the values change outside it (daily Banco Central refresh).
  const key = `${f.settings.indexes_source}-${f.settings.indexes_fetched_on}-${f.settings.cdi_annual_ppm}-${f.settings.selic_annual_ppm}-${f.settings.ipca_annual_ppm}`
  return (
    <Section
      id="indices"
      title="Índices e cotações de ativos"
      description="Usados para estimar a renda fixa (Selic, CDI, IPCA) e atualizar preços de ações e FIIs."
    >
      <IndexesForm key={key} />
    </Section>
  )
}

function IndexesForm() {
  const f = useFinance()
  const client = useQueryClient()
  const s = f.settings
  const [selic, setSelic] = useState(pctToText(s.selic_annual_ppm))
  const [cdi, setCdi] = useState(pctToText(s.cdi_annual_ppm))
  const [ipca, setIpca] = useState(pctToText(s.ipca_annual_ppm))
  const [token, setToken] = useState(s.brapi_token)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [fetching, setFetching] = useState(false)

  async function persist(patch: Partial<Settings>) {
    if (f.settingsRow) await repositories.settings.update(f.settingsRow.id, patch)
    else await repositories.settings.create(patch)
    await client.invalidateQueries({ queryKey: ['settings'] })
  }

  async function save(e: FormEvent) {
    e.preventDefault()
    const values = { selic: textToPpm(selic), cdi: textToPpm(cdi), ipca: textToPpm(ipca) }
    const next: Record<string, string> = {}
    if (values.selic === null) next.selic = 'Use um percentual como 13,75.'
    if (values.cdi === null) next.cdi = 'Use um percentual como 10,65.'
    if (values.ipca === null) next.ipca = 'Use um percentual como 4,5.'
    setErrors(next)
    if (values.selic === null || values.cdi === null || values.ipca === null) return
    const typed = values.selic !== s.selic_annual_ppm || values.cdi !== s.cdi_annual_ppm || values.ipca !== s.ipca_annual_ppm
    await persist({
      selic_annual_ppm: values.selic,
      cdi_annual_ppm: values.cdi,
      ipca_annual_ppm: values.ipca,
      brapi_token: token.trim(),
      // A value typed by hand wins: stop the daily Banco Central refresh until the user asks for it again.
      ...(typed ? { indexes_source: 'manual' as const, indexes_ref: null } : {}),
    })
    toast.success('Índices salvos.')
  }

  async function fetchFromBcb() {
    setFetching(true)
    try {
      const { readings, failed } = await fetchBcbIndexes()
      if (!Object.keys(readings).length) {
        toast.error('O Banco Central não respondeu. Os valores atuais foram mantidos; tente de novo mais tarde.')
        return
      }
      await persist(bcbPatch(s, readings, f.today))
      const got = (Object.keys(readings) as IndexKey[]).map((k) => `${INDEX_NAME[k]} ${pctToText(readings[k]!.ppm)}%`).join(', ')
      if (failed.length) toast.warning(`Atualizado: ${got}. Sem resposta para ${failed.map((k) => INDEX_NAME[k]).join(', ')}; o valor anterior foi mantido.`)
      else toast.success(`Índices do Banco Central: ${got}.`)
    } finally {
      setFetching(false)
    }
  }

  const ref = s.indexes_ref
  return (
    <form onSubmit={save} className="grid gap-4 sm:max-w-lg" noValidate>
      <div className="grid grid-cols-3 gap-3">
        <Field label="Selic ao ano (%)" error={errors.selic}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={selic} onChange={(e) => setSelic(e.target.value)} />}
        </Field>
        <Field label="CDI ao ano (%)" error={errors.cdi}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={cdi} onChange={(e) => setCdi(e.target.value)} />}
        </Field>
        <Field label="IPCA ao ano (%)" error={errors.ipca}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={ipca} onChange={(e) => setIpca(e.target.value)} />}
        </Field>
      </div>
      <div className="-mt-1 flex flex-col items-start gap-1">
        <Button type="button" variant="outline" onClick={fetchFromBcb} disabled={fetching}>
          <RefreshCw className={cn(fetching && 'animate-spin')} aria-hidden /> {fetching ? 'Buscando...' : 'Buscar do Banco Central'}
        </Button>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {s.indexes_source === 'bcb' && s.indexes_fetched_on ? (
            <>
              Banco Central, atualizado em {shortDate(s.indexes_fetched_on)} e de novo a cada dia que você abrir o app
              {ref && (
                <>
                  {' '}
                  · {(['selic', 'cdi', 'ipca'] as const).filter((k) => ref[k]).map((k) => `${INDEX_NAME[k]} de ${refLabel(k, ref[k]!)}`).join(', ')}
                </>
              )}
              .
            </>
          ) : (
            'Valores informados à mão. Buscar no Banco Central passa a atualizá-los todo dia; editar um valor volta para o modo manual.'
          )}
        </p>
      </div>
      <Field label="Token da brapi (opcional)" hint="Grátis em brapi.dev. Sem ele, os preços de ações e FIIs são informados à mão.">
        {(p) => <Input {...p} value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" spellCheck={false} />}
      </Field>
      <Button type="submit" className="justify-self-start">
        Salvar índices
      </Button>
    </form>
  )
}
