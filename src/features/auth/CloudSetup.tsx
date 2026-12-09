import { useQueryClient } from '@tanstack/react-query'
import { useMemo, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { browserCollections, clearBrowserData } from '@/data/browser-data'
import { existingCategories, existingIds, localProfiles, planCloudImport, runCloudImport } from '@/data/cloud-import'
import { DEFAULT_CATEGORIES } from '@/domain/default-categories'
import { formatMoney, money, parseAmount } from '@/domain/money'
import { signOut, useAuth } from './auth-store'

/** First login in the cloud: create the profile and, if this browser has local data, bring it to the account. */
export function CloudSetupScreen() {
  const client = useQueryClient()
  const session = useAuth((s) => s.session)
  const collections = useMemo(() => browserCollections(), [])
  const locals = useMemo(() => localProfiles(collections).filter((p) => p.rows > 0 || collections.profiles?.length === 1), [collections])
  const [source, setSource] = useState<string>(locals[0]?.id ?? '')
  const chosen = locals.find((p) => p.id === source)
  const [name, setName] = useState(chosen?.name ?? '')
  const [income, setIncome] = useState(chosen ? String(chosen.monthly_income_minor / 100).replace('.', ',') : '')
  const [errors, setErrors] = useState<{ name?: string; income?: string; form?: string }>({})
  const [progress, setProgress] = useState<string | null>(null)
  const [done, setDone] = useState<number | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = income.trim() ? parseAmount(income, 'BRL') : money(0, 'BRL')
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Como devemos chamar você?'
    if (!parsed || parsed.amountMinor < 0) next.income = 'Use um valor como 8.500,00, ou deixe em branco.'
    setErrors(next)
    if (Object.keys(next).length || !parsed || !session) return
    try {
      setProgress('Criando seu perfil…')
      await repositories.profiles.createMany(
        [{ id: session.user.id, name: name.trim(), base_currency: 'BRL', monthly_income_minor: parsed.amountMinor } as never],
        { keepIds: true },
      )
      if (chosen) {
        setProgress('Enviando seus dados…')
        const plan = planCloudImport(collections, chosen.id, await existingIds(), await existingCategories())
        const sent = await runCloudImport(plan, (d, t) => setProgress(`Enviando seus dados… ${d} de ${t}`))
        setDone(sent)
      } else {
        for (const category of DEFAULT_CATEGORIES) await repositories.categories.create({ ...category, parent_id: null })
        await client.invalidateQueries()
      }
    } catch (err) {
      setErrors({ form: err instanceof Error ? err.message : 'Não foi possível concluir. Tente de novo.' })
    } finally {
      setProgress(null)
    }
  }

  async function finish(clear: boolean) {
    if (clear) clearBrowserData()
    await client.invalidateQueries()
    toast.success(clear ? 'Dados na sua conta. A cópia deste navegador foi apagada.' : 'Dados na sua conta.')
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md">
        <h1 className="text-2xl font-semibold tracking-tight">Bem-vindo ao Trilha</h1>
        {done !== null ? (
          <div className="mt-6 grid gap-4 rounded-xl border bg-card p-6" role="status">
            <p>
              {done} registros foram enviados para a sua conta. Ainda existe uma cópia deles neste navegador, sem senha. Recomendamos apagar.
            </p>
            <Button onClick={() => finish(true)}>Apagar a cópia deste navegador</Button>
            <Button variant="outline" onClick={() => finish(false)}>
              Manter por enquanto
            </Button>
          </div>
        ) : (
          <form onSubmit={submit} className="mt-6 grid gap-4 rounded-xl border bg-card p-6" noValidate>
            {locals.length > 0 && (
              <fieldset className="grid gap-2">
                <legend className="mb-1 text-sm font-medium">Encontramos dados deste navegador. Levar para a sua conta?</legend>
                {locals.map((p) => (
                  <label key={p.id} className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm has-checked:border-primary">
                    <input
                      type="radio"
                      name="source"
                      checked={source === p.id}
                      onChange={() => {
                        setSource(p.id)
                        setName(p.name)
                        setIncome(String(p.monthly_income_minor / 100).replace('.', ','))
                      }}
                    />
                    <span className="flex-1">
                      <span className="font-medium">{p.name}</span>
                      <span className="block text-muted-foreground">
                        {p.rows} registros · renda {formatMoney(money(p.monthly_income_minor, 'BRL'))}
                      </span>
                    </span>
                  </label>
                ))}
                <label className="flex items-center gap-3 rounded-lg border px-3 py-2 text-sm has-checked:border-primary">
                  <input type="radio" name="source" checked={source === ''} onChange={() => setSource('')} />
                  Começar do zero
                </label>
                {locals.length > 1 && (
                  <p className="text-xs text-muted-foreground">
                    Os outros perfis eram simulados e não entram. Grupos vêm sem os membros simulados; convide as pessoas por e-mail depois.
                  </p>
                )}
              </fieldset>
            )}
            <Field label="Seu nome" error={errors.name}>
              {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" />}
            </Field>
            <Field label="Renda mensal (opcional)" error={errors.income} hint="Usada para dividir contas de grupo de forma proporcional.">
              {(p) => <Input {...p} inputMode="decimal" className="tabular" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="0,00" />}
            </Field>
            {errors.form && (
              <p role="alert" className="text-sm text-negative">
                {errors.form} Se o perfil já tiver sido criado, termine em Configurações → Dados deste navegador: o envio continua de onde parou.
              </p>
            )}
            <Button type="submit" className="h-10" disabled={progress !== null}>
              {progress ?? (chosen ? 'Criar perfil e trazer os dados' : 'Começar')}
            </Button>
            <button type="button" className="text-sm text-muted-foreground hover:underline" onClick={() => void signOut()}>
              Sair
            </button>
          </form>
        )}
      </div>
    </main>
  )
}
