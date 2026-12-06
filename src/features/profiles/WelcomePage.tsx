import { useQueryClient } from '@tanstack/react-query'
import { useState, type FormEvent } from 'react'
import { Field } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { money, parseAmount } from '@/domain/money'
import { createProfile } from './createProfile'
import { Avatar } from '@/app/ProfileSwitcher'

/** First run, or no active profile: pick an existing simulated profile or create one. */
export function WelcomePage() {
  const { data: profiles = [] } = useCollection('profiles')
  const setActive = useSession((s) => s.setActiveProfile)
  const client = useQueryClient()
  const [name, setName] = useState('')
  const [income, setIncome] = useState('')
  const [errors, setErrors] = useState<{ name?: string; income?: string }>({})
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = income.trim() ? parseAmount(income, 'BRL') : money(0, 'BRL')
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Como devemos chamar você?'
    if (!parsed || parsed.amountMinor < 0) next.income = 'Use um valor como 8.500,00, ou deixe em branco.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    setBusy(true)
    await createProfile({ name: name.trim(), monthlyIncomeMinor: parsed.amountMinor })
    await client.invalidateQueries()
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-8 flex items-center gap-2">
          <span aria-hidden className="grid size-8 place-items-center rounded-lg bg-primary font-bold text-primary-foreground">
            T
          </span>
          <span className="text-xl font-bold tracking-tight">Trilha</span>
        </div>
        <h1 className="text-3xl font-semibold tracking-tight text-balance">Seu dinheiro todo em um lugar, do planejado ao real.</h1>
        <p className="mt-3 text-muted-foreground">
          Os dados ficam só neste navegador. Crie seu perfil para começar; dá para criar outros depois e testar grupos.
        </p>

        {profiles.length > 0 && (
          <div className="mt-8">
            <h2 className="mb-2 text-sm font-medium">Continuar como</h2>
            <ul className="rounded-xl border bg-card">
              {profiles.map((p) => (
                <li key={p.id} className="border-b last:border-0">
                  <button
                    type="button"
                    className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted"
                    onClick={() => {
                      setActive(p.id)
                      client.invalidateQueries()
                    }}
                  >
                    <Avatar name={p.name} className="size-8" />
                    <span className="font-medium">{p.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <form onSubmit={submit} className="mt-8 grid gap-4 rounded-xl border bg-card p-6" noValidate>
          <h2 className="font-semibold">{profiles.length > 0 ? 'Ou crie um novo perfil' : 'Criar seu perfil'}</h2>
          <Field label="Seu nome" error={errors.name}>
            {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoComplete="given-name" autoFocus={profiles.length === 0} />}
          </Field>
          <Field label="Renda mensal (opcional)" error={errors.income} hint="Usada para dividir contas de grupo de forma proporcional.">
            {(p) => <Input {...p} inputMode="decimal" className="tabular" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="0,00" />}
          </Field>
          <Button type="submit" className="h-10" disabled={busy}>
            {busy ? 'Criando…' : 'Começar'}
          </Button>
        </form>
      </div>
    </main>
  )
}
