import { useQueryClient } from '@tanstack/react-query'
import { Check, Download, Upload } from 'lucide-react'
import { useRef, useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Avatar } from '@/app/ProfileSwitcher'
import { ThemePicker } from '@/app/ThemeToggle'
import { Field } from '@/components/form'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { store } from '@/data'
import { backupFileName, exportBackup, importBackup, parseBackupFile, type BackupFile } from '@/data/backup'
import { useCollection, useCollectionMutations } from '@/data/hooks'
import { useSession } from '@/data/session'
import { formatMoney, money, parseAmount, toInputString } from '@/domain/money'
import { createProfile } from '@/features/profiles/createProfile'
import { FxSection, IndexesSection } from './MarketSections'
import { BACKEND } from '@/data/backend'
import { AccountSection, BrowserDataSection, CloudBackupSection } from './CloudSections'

const CLOUD = BACKEND === 'supabase'

function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} className="grid scroll-mt-8 gap-6 border-b py-8 first:pt-0 last:border-0 lg:grid-cols-[18rem_1fr]">
      <div>
        <h2 className="font-semibold">{title}</h2>
        <p className="mt-1 text-sm text-muted-foreground">{description}</p>
      </div>
      <div>{children}</div>
    </section>
  )
}

function NewProfileForm() {
  const [name, setName] = useState('')
  const [income, setIncome] = useState('')
  const [errors, setErrors] = useState<{ name?: string; income?: string }>({})
  const client = useQueryClient()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = income.trim() ? parseAmount(income, 'BRL') : money(0, 'BRL')
    const next: typeof errors = {}
    if (!name.trim()) next.name = 'Dê um nome ao perfil.'
    if (!parsed || parsed.amountMinor < 0) next.income = 'Use um valor como 8.500,00.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    await createProfile({ name: name.trim(), monthlyIncomeMinor: parsed.amountMinor })
    await client.invalidateQueries()
    toast.success(`Perfil ${name.trim()} criado e ativo.`)
    setName('')
    setIncome('')
  }

  return (
    <form onSubmit={submit} className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-start" noValidate>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Ana" />}
      </Field>
      <Field label="Renda mensal" error={errors.income}>
        {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={income} onChange={(e) => setIncome(e.target.value)} placeholder="0,00" />}
      </Field>
      <Button type="submit" className="h-9 sm:mt-6">
        Criar perfil
      </Button>
    </form>
  )
}

function ProfilesSection() {
  const { data: profiles = [] } = useCollection('profiles')
  const { update } = useCollectionMutations('profiles')
  const activeId = useSession((s) => s.activeProfileId)
  const setActive = useSession((s) => s.setActiveProfile)
  const client = useQueryClient()
  const [editingIncome, setEditingIncome] = useState<{ id: string; value: string } | null>(null)

  return (
    <Section
      id="perfis"
      title="Perfis"
      description="Cada perfil simula uma pessoa neste navegador. Use para testar grupos antes do login de verdade (versão na nuvem)."
    >
      <ul className="mb-4 rounded-xl border bg-card">
        {profiles.map((p) => (
          <li key={p.id} className="flex flex-wrap items-center gap-3 border-b px-5 py-3 last:border-0">
            <Avatar name={p.name} className="size-9" />
            <span className="min-w-0 flex-1">
              <span className="block font-medium">{p.name}</span>
              {editingIncome?.id === p.id ? (
                <form
                  className="mt-1 flex items-center gap-2"
                  onSubmit={(e) => {
                    e.preventDefault()
                    const parsed = parseAmount(editingIncome.value, 'BRL')
                    if (!parsed) return toast.error('Valor inválido. Use algo como 8.500,00.')
                    update.mutate({ id: p.id, patch: { monthly_income_minor: parsed.amountMinor } })
                    setEditingIncome(null)
                  }}
                >
                  <Input
                    aria-label={`Renda mensal de ${p.name}`}
                    className="tabular h-8 w-36 text-right"
                    value={editingIncome.value}
                    onChange={(e) => setEditingIncome({ id: p.id, value: e.target.value })}
                    autoFocus
                  />
                  <Button size="sm" type="submit">
                    Salvar
                  </Button>
                  <Button size="sm" variant="ghost" type="button" onClick={() => setEditingIncome(null)}>
                    Cancelar
                  </Button>
                </form>
              ) : (
                <button
                  type="button"
                  className="tabular text-sm text-muted-foreground hover:text-foreground hover:underline"
                  onClick={() => setEditingIncome({ id: p.id, value: toInputString(money(p.monthly_income_minor, 'BRL')) })}
                >
                  Renda mensal {formatMoney(money(p.monthly_income_minor, 'BRL'))}
                </button>
              )}
            </span>
            {p.id === activeId ? (
              <span className="flex items-center gap-1 text-sm font-medium text-primary">
                <Check className="size-4" aria-hidden /> Ativo
              </span>
            ) : (
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  setActive(p.id)
                  client.invalidateQueries()
                  toast.success(`Agora você está como ${p.name}.`)
                }}
              >
                Usar este perfil
              </Button>
            )}
          </li>
        ))}
      </ul>
      <NewProfileForm />
    </Section>
  )
}

/** Cloud: the signed-in user's own profile (name and income; members of a shared group can read them). */
function MyProfileSection() {
  const { data: profiles = [] } = useCollection('profiles')
  const { update } = useCollectionMutations('profiles')
  const me = useSession((s) => s.activeProfileId)
  const profile = profiles.find((p) => p.id === me)
  const [name, setName] = useState<string | null>(null)
  const [income, setIncome] = useState<string | null>(null)
  if (!profile) return null
  const nameValue = name ?? profile.name
  const incomeValue = income ?? toInputString(money(profile.monthly_income_minor, 'BRL'))
  return (
    <Section id="perfil" title="Perfil" description="Nome e renda mensal. Quem está num grupo com você vê os dois, para a divisão proporcional.">
      <form
        className="grid gap-3 rounded-xl border bg-card p-5 sm:grid-cols-[1fr_12rem_auto] sm:items-start"
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const parsed = parseAmount(incomeValue, 'BRL')
          if (!nameValue.trim()) return toast.error('Dê um nome ao perfil.')
          if (!parsed || parsed.amountMinor < 0) return toast.error('Renda inválida. Use algo como 8.500,00.')
          update.mutate(
            { id: profile.id, patch: { name: nameValue.trim(), monthly_income_minor: parsed.amountMinor } },
            { onSuccess: () => toast.success('Perfil atualizado.') },
          )
        }}
      >
        <Field label="Nome">{(p) => <Input {...p} value={nameValue} onChange={(e) => setName(e.target.value)} />}</Field>
        <Field label="Renda mensal">
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={incomeValue} onChange={(e) => setIncome(e.target.value)} />}
        </Field>
        <Button type="submit" className="h-9 sm:mt-6">
          Salvar
        </Button>
      </form>
    </Section>
  )
}

function BackupSection() {
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const [meta, setMeta] = useState(() => store.meta())
  const usage = store.usage()
  const client = useQueryClient()

  function download() {
    const file = exportBackup(store)
    const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = backupFileName()
    a.click()
    URL.revokeObjectURL(url)
    setMeta(store.meta())
    toast.success('Backup baixado.')
  }

  async function pick(file: File | undefined) {
    if (!file) return
    try {
      setPending(parseBackupFile(await file.text()))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Arquivo inválido.')
    } finally {
      if (fileInput.current) fileInput.current.value = ''
    }
  }

  return (
    <Section
      id="backup"
      title="Backup"
      description="Seus dados ficam só neste navegador. Baixe um backup com frequência e guarde em um lugar seguro."
    >
      <div className="rounded-xl border bg-card p-5">
        <dl className="mb-5 grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">Último backup</dt>
            <dd className="mt-0.5 font-medium">
              {meta.lastBackupAt ? new Date(meta.lastBackupAt).toLocaleString('pt-BR', { dateStyle: 'long', timeStyle: 'short' }) : 'Nunca'}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Espaço usado no navegador</dt>
            <dd className="tabular mt-0.5 font-medium">
              {(usage.bytes / 1024).toLocaleString('pt-BR', { maximumFractionDigits: 0 })} KB de ~5 MB ({Math.round(usage.ratio * 100)}%)
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button onClick={download}>
            <Download aria-hidden />
            Baixar backup
          </Button>
          <Button variant="outline" onClick={() => fileInput.current?.click()}>
            <Upload aria-hidden />
            Restaurar de um arquivo
          </Button>
          <input
            ref={fileInput}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(e) => pick(e.target.files?.[0])}
          />
        </div>
      </div>

      <AlertDialog open={pending !== null} onOpenChange={(open) => !open && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Substituir os dados atuais?</AlertDialogTitle>
            <AlertDialogDescription>
              O backup de {pending ? new Date(pending.exportedAt).toLocaleString('pt-BR') : ''} vai substituir tudo o que está neste
              navegador, de todos os perfis. Baixe um backup do estado atual antes, se tiver dúvida.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={async () => {
                if (!pending) return
                const result = importBackup(store, pending)
                setPending(null)
                useSession.getState().setActiveProfile(null)
                await client.invalidateQueries()
                toast.success(`Backup restaurado: ${result.rows} registros. Escolha um perfil.`)
              }}
            >
              Substituir dados
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  )
}

function AppearanceSection() {
  return (
    <Section id="aparencia" title="Aparência" description="Tema claro, escuro ou o mesmo do sistema. Fica salvo neste navegador.">
      <ThemePicker />
    </Section>
  )
}

export function SettingsPage() {
  return (
    <div className="flex flex-col gap-8">
      <h1 className="text-2xl font-semibold tracking-tight">Configurações</h1>
      <div>
        {CLOUD ? (
          <>
            <AccountSection Section={Section} />
            <MyProfileSection />
          </>
        ) : (
          <ProfilesSection />
        )}
        <AppearanceSection />
        <FxSection Section={Section} />
        <IndexesSection Section={Section} />
        {CLOUD ? (
          <>
            <CloudBackupSection Section={Section} />
            <BrowserDataSection Section={Section} />
          </>
        ) : (
          <BackupSection />
        )}
      </div>
    </div>
  )
}
