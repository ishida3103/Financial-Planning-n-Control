import { useQueryClient } from '@tanstack/react-query'
import { format } from 'date-fns'
import { ArrowLeft, FileUp, TriangleAlert } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, Panel } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { useCollection } from '@/data/hooks'
import { guessMapping, isPossibleDuplicate, mapRows, parseCsv, parseOfx, suggestCategory, type ImportedLine } from '@/domain/import'
import { invoiceMonthFor } from '@/domain/ledger'
import type { ImportProfile } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'

type Mapping = Pick<ImportProfile, 'date_column' | 'description_column' | 'amount_column' | 'date_format' | 'invert_sign'>
interface Row extends ImportedLine {
  include: boolean
  duplicate: boolean
  category_id: string
  skipped?: string
}

const DATE_FORMATS: ImportProfile['date_format'][] = ['dd/MM/yyyy', 'dd/MM/yy', 'yyyy-MM-dd', 'MM/dd/yyyy']

async function readTable(file: File): Promise<{ headers: string[]; rows: string[][] }> {
  if (/\.xlsx?$/i.test(file.name)) {
    const { default: readXlsxFile } = await import('read-excel-file/browser')
    const [sheet] = await readXlsxFile(file)
    const cell = (v: unknown) => (v instanceof Date ? format(v, 'dd/MM/yyyy') : v === null || v === undefined ? '' : String(v))
    const [headers = [], ...rows] = (sheet?.data ?? []).map((r) => r.map(cell))
    return { headers, rows }
  }
  return parseCsv(await file.text())
}

/** Import wizard (RF-56, RF-57): destination → file → column mapping (CSV/Excel) → review → confirm. */
export function ImportPage() {
  const f = useFinance()
  const { data: profiles = [] } = useCollection('importProfiles')
  const client = useQueryClient()
  const navigate = useNavigate()
  const fileInput = useRef<HTMLInputElement>(null)
  const [dest, setDest] = useState(f.activeAccounts[0] ? `account:${f.activeAccounts[0].id}` : '')
  const [fileName, setFileName] = useState('')
  const [table, setTable] = useState<{ headers: string[]; rows: string[][] } | null>(null)
  const [mapping, setMapping] = useState<Mapping | null>(null)
  const [profileName, setProfileName] = useState('')
  const [rows, setRows] = useState<Row[] | null>(null)
  const [errorRows, setErrorRows] = useState<number[]>([])
  const [busy, setBusy] = useState(false)
  const [destType, destId] = dest.split(':') as ['account' | 'card', string]
  const card = destType === 'card' ? f.card(destId) : undefined
  const currency = (card ?? f.account(destId))?.currency ?? 'BRL'

  const existing = useMemo(
    () =>
      f.transactions.filter((t) => (destType === 'card' ? t.card_id === destId : t.account_id === destId || t.to_account_id === destId)),
    [f.transactions, destType, destId],
  )

  function review(lines: ImportedLine[]) {
    setRows(
      lines.map((l) => {
        const duplicate = isPossibleDuplicate(l, existing)
        const skipped = card && l.amount_minor > 0 ? 'Crédito na fatura (estorno ou pagamento): não é importado.' : undefined
        const kind = l.amount_minor < 0 ? 'expense' : 'income'
        const history = f.transactions.filter((t) => t.kind === kind)
        return { ...l, duplicate, include: !duplicate && !skipped, skipped, category_id: suggestCategory(l.description, history) ?? '' }
      }),
    )
  }

  async function pick(file: File | undefined) {
    if (!file) return
    setFileName(file.name)
    setRows(null)
    setErrorRows([])
    try {
      if (/\.ofx$/i.test(file.name) || (await file.slice(0, 200).text()).includes('OFX')) {
        setTable(null)
        setMapping(null)
        const lines = parseOfx(await file.text())
        if (!lines.length) throw new Error('Nenhum lançamento encontrado neste OFX.')
        review(lines)
        return
      }
      const t = await readTable(file)
      if (!t.headers.length || !t.rows.length) throw new Error('O arquivo está vazio ou não tem cabeçalho na primeira linha.')
      setTable(t)
      const saved = profiles.find((p) => [p.date_column, p.description_column, p.amount_column].every((c) => t.headers.includes(c)))
      setMapping(saved ?? { ...guessMapping(t.headers), date_format: 'dd/MM/yyyy', invert_sign: false })
      setProfileName(saved?.name ?? (card?.institution || f.account(destId)?.institution || ''))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível ler o arquivo.')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  async function applyMapping() {
    if (!table || !mapping) return
    if (!mapping.date_column || !mapping.description_column || !mapping.amount_column)
      return toast.error('Escolha as colunas de data, descrição e valor.')
    const { lines, errors } = mapRows(table.headers, table.rows, mapping)
    setErrorRows(errors)
    if (!lines.length) return toast.error('Nenhuma linha pôde ser lida. Confira as colunas e o formato da data.')
    if (profileName.trim()) {
      const existingProfile = profiles.find((p) => p.name === profileName.trim())
      if (existingProfile) await repositories.importProfiles.update(existingProfile.id, mapping)
      else await repositories.importProfiles.create({ ...mapping, name: profileName.trim() })
      await client.invalidateQueries({ queryKey: ['importProfiles'] })
    }
    review(lines)
  }

  async function confirm() {
    if (!rows) return
    const chosen = rows.filter((r) => r.include)
    if (!chosen.length) return toast.error('Nenhuma linha marcada para importar.')
    setBusy(true)
    try {
      await repositories.transactions.createMany(
        chosen.map((r) => ({
          kind: r.amount_minor < 0 ? ('expense' as const) : ('income' as const),
          status: 'done' as const,
          date: r.date,
          description: r.description.slice(0, 120),
          amount_minor: Math.abs(r.amount_minor),
          currency,
          account_id: card ? null : destId,
          card_id: card ? destId : null,
          invoice_month: card ? invoiceMonthFor(card, r.date) : null,
          category_id: r.category_id || null,
          import_id: r.external_id.slice(0, 200),
        })),
      )
      await client.invalidateQueries({ queryKey: ['transactions'] })
      toast.success(`${chosen.length} lançamentos importados.`)
      navigate('/lancamentos')
    } finally {
      setBusy(false)
    }
  }

  const update = (i: number, patch: Partial<Row>) => setRows((rs) => rs!.map((r, j) => (j === i ? { ...r, ...patch } : r)))
  const included = rows?.filter((r) => r.include) ?? []
  const dupCount = rows?.filter((r) => r.duplicate).length ?? 0
  const account = destType === 'account' ? f.account(destId) : undefined
  const beforeOpening = account ? included.filter((r) => r.date < account.opening_date).length : 0

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/lancamentos" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden /> Lançamentos
        </Link>
        <h1 className="mt-2 text-2xl font-semibold tracking-tight">Importar extrato ou fatura</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          OFX, CSV ou Excel de qualquer banco. A configuração de colunas fica salva para a próxima vez.
        </p>
      </div>

      <Panel title="1. Para onde vão os lançamentos">
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] sm:items-end">
          <Field label="Conta ou cartão">
            {(p) => (
              <NativeSelect {...p} value={dest} onChange={(e) => (setDest(e.target.value), setRows(null), setTable(null))}>
                <option value="">Escolha</option>
                <optgroup label="Contas (extrato)">
                  {f.activeAccounts.map((a) => (
                    <option key={a.id} value={`account:${a.id}`}>
                      {a.name}
                    </option>
                  ))}
                </optgroup>
                {f.cards.length > 0 && (
                  <optgroup label="Cartões (fatura)">
                    {f.cards.map((c) => (
                      <option key={c.id} value={`card:${c.id}`}>
                        {c.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </NativeSelect>
            )}
          </Field>
          <Button disabled={!dest} onClick={() => fileInput.current?.click()}>
            <FileUp aria-hidden />
            {fileName ? 'Escolher outro arquivo' : 'Escolher arquivo'}
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept=".ofx,.csv,.txt,.xlsx,.xls"
            className="sr-only"
            tabIndex={-1}
            aria-label="Arquivo do extrato"
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>
        {fileName && <p className="mt-3 text-sm text-muted-foreground">Arquivo: {fileName}</p>}
        {card && <p className="mt-2 text-sm text-muted-foreground">Na fatura, valores negativos são compras. Se o seu banco usa o contrário, marque "Inverter sinal".</p>}
      </Panel>

      {table && mapping && !rows && (
        <Panel title="2. Quais colunas são quais">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {(
              [
                ['date_column', 'Data'],
                ['description_column', 'Descrição'],
                ['amount_column', 'Valor'],
              ] as const
            ).map(([key, label]) => (
              <Field key={key} label={`Coluna de ${label.toLowerCase()}`}>
                {(p) => (
                  <NativeSelect {...p} value={mapping[key]} onChange={(e) => setMapping({ ...mapping, [key]: e.target.value })}>
                    <option value="">Escolha</option>
                    {table.headers.map((h) => (
                      <option key={h}>{h}</option>
                    ))}
                  </NativeSelect>
                )}
              </Field>
            ))}
            <Field label="Formato da data">
              {(p) => (
                <NativeSelect {...p} value={mapping.date_format} onChange={(e) => setMapping({ ...mapping, date_format: e.target.value as Mapping['date_format'] })}>
                  {DATE_FORMATS.map((d) => (
                    <option key={d} value={d}>
                      {d.replace('dd', 'DD').replace('MM', 'MM').replace('yyyy', 'AAAA').replace('yy', 'AA')}
                    </option>
                  ))}
                </NativeSelect>
              )}
            </Field>
            <Field label="Salvar como (nome do banco)" hint="Na próxima importação deste banco, as colunas já vêm escolhidas.">
              {(p) => <Input {...p} value={profileName} onChange={(e) => setProfileName(e.target.value)} placeholder="Itaú" />}
            </Field>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input type="checkbox" className="size-4 accent-[var(--primary)]" checked={mapping.invert_sign} onChange={(e) => setMapping({ ...mapping, invert_sign: e.target.checked })} />
              Inverter sinal (gastos vêm positivos no arquivo)
            </label>
          </div>
          <div className="relative mt-4 overflow-x-auto rounded-lg border">
            <table className="w-full text-sm">
              <caption className="sr-only">Primeiras linhas do arquivo</caption>
              <thead className="bg-muted text-left">
                <tr>
                  {table.headers.map((h) => (
                    <th key={h} className="px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {table.rows.slice(0, 4).map((r, i) => (
                  <tr key={i} className="border-t">
                    {table.headers.map((_, j) => (
                      <td key={j} className="px-3 py-2 whitespace-nowrap">
                        {r[j]}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Button className="mt-4" onClick={applyMapping}>
            Continuar
          </Button>
        </Panel>
      )}

      {rows && (
        <Panel
          title={`${table ? '3' : '2'}. Revise antes de importar`}
          action={
            <span className="text-sm text-muted-foreground">
              {included.length} de {rows.length} marcadas
            </span>
          }
        >
          {dupCount > 0 && (
            <p className="mb-3 flex items-start gap-2 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-100">
              <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
              {dupCount} {dupCount === 1 ? 'linha parece já ter sido lançada' : 'linhas parecem já ter sido lançadas'} (mesmo valor, até um dia de
              diferença). Elas ficam desmarcadas; marque se forem lançamentos diferentes.
            </p>
          )}
          {beforeOpening > 0 && account && (
            <p className="mb-3 text-sm text-muted-foreground">
              {beforeOpening} {beforeOpening === 1 ? 'linha é anterior' : 'linhas são anteriores'} ao saldo inicial da conta (
              {account.opening_date.split('-').reverse().join('/')}): entram no histórico e nos relatórios, mas não mudam o saldo, que já as inclui.
            </p>
          )}
          {errorRows.length > 0 && (
            <p className="mb-3 text-sm text-muted-foreground">
              Linhas ignoradas por data ou valor ilegível: {errorRows.slice(0, 10).join(', ')}
              {errorRows.length > 10 ? '…' : ''}
            </p>
          )}
          <div className="relative overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Lançamentos encontrados no arquivo</caption>
              <thead className="text-left text-muted-foreground">
                <tr className="border-b">
                  <th className="py-2 pr-2 font-medium">
                    <span className="sr-only">Importar</span>
                  </th>
                  <th className="py-2 pr-3 font-medium">Data</th>
                  <th className="py-2 pr-3 font-medium">Descrição</th>
                  <th className="py-2 pr-3 font-medium">Categoria</th>
                  <th className="py-2 text-right font-medium">Valor</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r, i) => {
                  const kind = r.amount_minor < 0 ? 'expense' : 'income'
                  return (
                    <tr key={r.external_id + i} className="border-b last:border-0">
                      <td className="py-2 pr-2">
                        <input
                          type="checkbox"
                          aria-label={`Importar ${r.description}`}
                          className="size-4 accent-[var(--primary)]"
                          checked={r.include}
                          disabled={!!r.skipped}
                          onChange={(e) => update(i, { include: e.target.checked })}
                        />
                      </td>
                      <td className="tabular py-2 pr-3 whitespace-nowrap">{r.date.split('-').reverse().join('/')}</td>
                      <td className="py-2 pr-3">
                        {r.description}
                        {r.duplicate && <span className="ml-2 rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-950 dark:bg-amber-950/60 dark:text-amber-100">Possível duplicado</span>}
                        {r.skipped && <span className="block text-xs text-muted-foreground">{r.skipped}</span>}
                      </td>
                      <td className="py-2 pr-3">
                        <NativeSelect aria-label={`Categoria de ${r.description}`} value={r.category_id} onChange={(e) => update(i, { category_id: e.target.value })} className="h-8 min-w-36">
                          <option value="">Sem categoria</option>
                          {f.categories
                            .filter((c) => c.kind === kind)
                            .map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.name}
                              </option>
                            ))}
                        </NativeSelect>
                      </td>
                      <td className="py-2 text-right">
                        <Amount minor={Math.abs(r.amount_minor)} currency={currency} signed={kind} />
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <Button onClick={confirm} disabled={busy || !included.length}>
              Importar {included.length} {included.length === 1 ? 'lançamento' : 'lançamentos'}
            </Button>
            {table && (
              <Button variant="outline" onClick={() => setRows(null)}>
                Voltar às colunas
              </Button>
            )}
          </div>
        </Panel>
      )}
    </div>
  )
}
