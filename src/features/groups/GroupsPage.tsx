import { useQueryClient } from '@tanstack/react-query'
import { Pencil, Plus, Trash2, UserPlus, X } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { useUi } from '@/app/ui-state'
import { Avatar } from '@/app/ProfileSwitcher'
import { Field, NativeSelect } from '@/components/form'
import { EmptyState, MonthStepper, PageHeader, Panel } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { repositories } from '@/data'
import { BACKEND } from '@/data/backend'
import { useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { money, parseAmount, toInputString } from '@/domain/money'
import type { Group } from '@/domain/schemas'
import { FULL_SHARE_BPS, validateShares } from '@/domain/split'
import { brl } from '@/lib/format'
import { cn } from '@/lib/utils'
import { GroupOverview } from './GroupOverview'
import { useMyGroups, type MyGroup } from './useMyGroups'
import { useInviteActions, useReceivedInvites, useSentInvites } from './invites'

const CLOUD = BACKEND === 'supabase'

/** Owner invites by e-mail; the person joins after signing in with that e-mail (and MFA) and accepting. */
function InviteMembers({ group }: { group: MyGroup }) {
  const [email, setEmail] = useState('')
  const [error, setError] = useState<string>()
  const { data: sent = [] } = useSentInvites(group.id, true)
  const { invite, cancel } = useInviteActions()

  async function submit(e: FormEvent) {
    e.preventDefault()
    const clean = email.trim().toLowerCase()
    if (!/^[^@s]+@[^@s]+.[^@s]+$/.test(clean)) return setError('Digite um e-mail válido.')
    if (sent.some((i) => i.email === clean)) return setError('Esse e-mail já foi convidado.')
    setError(undefined)
    try {
      await invite.mutateAsync({ groupId: group.id, email: clean })
      setEmail('')
      toast.success(`Convite registrado. Peça para ${clean} entrar no Trilha com esse e-mail e aceitar em Grupos.`)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Não foi possível convidar.')
    }
  }

  return (
    <div className="mt-4 grid gap-3">
      {sent.length > 0 && (
        <ul className="grid gap-1 text-sm">
          {sent.map((i) => (
            <li key={i.id} className="flex items-center gap-2">
              <span className="min-w-0 flex-1 truncate text-muted-foreground">
                {i.email} <span className="text-xs">· convite pendente</span>
              </span>
              <Button variant="ghost" size="icon" aria-label={`Cancelar convite de ${i.email}`} onClick={() => cancel.mutate(i.id)}>
                <X />
              </Button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={submit} className="flex items-start gap-2" noValidate>
        <div className="flex-1">
          <Field label="Convidar por e-mail" error={error}>
            {(p) => <Input {...p} type="email" autoComplete="off" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="pessoa@email.com" />}
          </Field>
        </div>
        <Button type="submit" variant="outline" className="mt-6" disabled={invite.isPending}>
          <UserPlus aria-hidden /> Convidar
        </Button>
      </form>
    </div>
  )
}

/** Invites addressed to the signed-in e-mail. */
function ReceivedInvites() {
  const { data: invites = [] } = useReceivedInvites()
  const { accept, cancel } = useInviteActions()
  if (!invites.length) return null
  return (
    <Panel title="Convites para você">
      <ul className="divide-y">
        {invites.map((i) => (
          <li key={i.id} className="flex flex-wrap items-center gap-3 py-2">
            <span className="min-w-0 flex-1">
              <span className="font-medium">{i.group_name}</span>
              <span className="block text-sm text-muted-foreground">Convite de {i.invited_by_name}. Ao entrar, os membros veem seu nome e sua renda mensal.</span>
            </span>
            <Button
              size="sm"
              onClick={async () => {
                try {
                  await accept.mutateAsync(i.id)
                  toast.success(`Você entrou em ${i.group_name}.`)
                } catch (err) {
                  toast.error(err instanceof Error ? err.message : 'Não foi possível aceitar.')
                }
              }}
            >
              Aceitar
            </Button>
            <Button size="sm" variant="ghost" onClick={() => cancel.mutate(i.id)}>
              Recusar
            </Button>
          </li>
        ))}
      </ul>
    </Panel>
  )
}

const invalidateGroups = (c: ReturnType<typeof useQueryClient>) => Promise.all([c.invalidateQueries({ queryKey: ['groups'] }), c.invalidateQueries({ queryKey: ['groupMembers'] })])

/** Equal custom shares that add up to exactly 100% (the first members absorb the remainder). */
const equalShares = (n: number) => Array.from({ length: n }, (_, i) => Math.floor(FULL_SHARE_BPS / n) + (i < FULL_SHARE_BPS % n ? 1 : 0))

function GroupForm({ initial, onDone }: { initial?: MyGroup; onDone: (id?: string) => void }) {
  const me = useSession((s) => s.activeProfileId)!
  const client = useQueryClient()
  const [name, setName] = useState(initial?.name ?? '')
  const [rule, setRule] = useState<Group['split_rule']>(initial?.split_rule ?? 'income_proportional')
  const [budget, setBudget] = useState(initial?.monthly_budget_minor ? toInputString(money(initial.monthly_budget_minor, 'BRL')) : '')
  const [errors, setErrors] = useState<Record<string, string>>({})

  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = budget.trim() ? parseAmount(budget, 'BRL') : { amountMinor: 0 }
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Dê um nome, por exemplo "Casa" ou "Viagem com amigos".'
    if (!parsed || parsed.amountMinor < 0) next.budget = 'Use um valor como 4.000,00, ou deixe vazio.'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = { name: name.trim(), split_rule: rule, monthly_budget_minor: parsed.amountMinor }
    if (initial) {
      await repositories.groups.update(initial.id, input)
      await invalidateGroups(client)
      onDone(initial.id)
    } else {
      const g = await repositories.groups.create(input)
      await repositories.groupMembers.create({ group_id: g.id, profile_id: me, role: 'owner', share_bps: FULL_SHARE_BPS })
      await invalidateGroups(client)
      toast.success(CLOUD ? 'Grupo criado. Agora convide os membros por e-mail.' : 'Grupo criado. Agora adicione os membros.')
      onDone(g.id)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Casa" autoFocus />}
      </Field>
      <Field label="Como dividir os gastos">
        {(p) => (
          <NativeSelect {...p} value={rule} onChange={(e) => setRule(e.target.value as Group['split_rule'])}>
            <option value="income_proportional">Proporcional à renda de cada um</option>
            <option value="custom">Percentual combinado por membro</option>
          </NativeSelect>
        )}
      </Field>
      <Field label="Orçamento mensal do grupo (opcional)" error={errors.budget} hint="Para gastos da casa, mercado, contas. A parte de cada um segue a divisão.">
        {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder="0,00" />}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Criar grupo'}</Button>
      </DialogFooter>
    </form>
  )
}

function Members({ group, isOwner }: { group: MyGroup; isOwner: boolean }) {
  const client = useQueryClient()
  const { data: profiles = [] } = useCollection('profiles')
  const [adding, setAdding] = useState('')
  const [shares, setShares] = useState<string[] | null>(null)
  const candidates = profiles.filter((p) => !group.members.some((m) => m.profile_id === p.id))
  const custom = group.split_rule === 'custom'
  const bps = group.members.map((m) => m.share_bps)
  const valid = validateShares(bps)

  async function rebalance(ids: string[]) {
    const eq = equalShares(ids.length)
    const members = await repositories.groupMembers.list()
    for (const [i, id] of ids.entries()) {
      const row = members.find((m) => m.group_id === group.id && m.profile_id === id)
      if (row) await repositories.groupMembers.update(row.id, { share_bps: eq[i] })
    }
  }

  async function add() {
    if (!adding) return
    await repositories.groupMembers.create({ group_id: group.id, profile_id: adding, role: 'member', share_bps: 0 })
    await rebalance([...group.members.map((m) => m.profile_id), adding])
    await invalidateGroups(client)
    setAdding('')
  }

  async function removeMember(id: string) {
    const row = group.members.find((m) => m.profile_id === id)
    if (!row) return
    await repositories.groupMembers.remove(row.id)
    await rebalance(group.members.filter((m) => m.profile_id !== id).map((m) => m.profile_id))
    await invalidateGroups(client)
  }

  async function saveShares() {
    if (!shares) return
    const values = shares.map((s) => Math.round(Number(s.replace(',', '.')) * 100))
    if (!validateShares(values)) return toast.error('Os percentuais precisam somar exatamente 100%.')
    for (const [i, m] of group.members.entries()) await repositories.groupMembers.update(m.id, { share_bps: values[i] })
    await invalidateGroups(client)
    setShares(null)
    toast.success('Divisão atualizada.')
  }

  return (
    <Panel
      title="Membros"
      action={
        isOwner &&
        custom &&
        !shares && (
          <Button size="sm" variant="outline" onClick={() => setShares(group.members.map((m) => (m.share_bps / 100).toLocaleString('pt-BR')))}>
            Editar percentuais
          </Button>
        )
      }
    >
      <ul className="divide-y">
        {group.members.map((m, i) => (
          <li key={m.id} className="flex items-center gap-3 py-2">
            <Avatar name={m.profile!.name} className="size-8 text-xs" />
            <span className="min-w-0 flex-1">
              <span className="font-medium">{m.profile!.name}</span>
              <span className="block text-xs text-muted-foreground">
                {m.role === 'owner' ? 'Criou o grupo' : 'Membro'} · renda {brl(m.profile!.monthly_income_minor)}
              </span>
            </span>
            {custom &&
              (shares ? (
                <Input
                  aria-label={`Percentual de ${m.profile!.name}`}
                  inputMode="decimal"
                  className="tabular h-8 w-20 text-right"
                  value={shares[i]}
                  onChange={(e) => setShares((s) => s!.map((x, j) => (j === i ? e.target.value : x)))}
                />
              ) : (
                <span className="tabular text-sm">{(m.share_bps / 100).toLocaleString('pt-BR')}%</span>
              ))}
            {isOwner && m.role !== 'owner' && (
              <Button variant="ghost" size="icon" aria-label={`Remover ${m.profile!.name} do grupo`} onClick={() => removeMember(m.profile_id)}>
                <X />
              </Button>
            )}
          </li>
        ))}
      </ul>
      {shares && (
        <div className="mt-3 flex gap-2">
          <Button size="sm" onClick={saveShares}>
            Salvar percentuais
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setShares(null)}>
            Cancelar
          </Button>
        </div>
      )}
      {custom && !valid && <p className="mt-2 text-sm text-negative">Os percentuais não somam 100%; até corrigir, a divisão segue a renda.</p>}
      {isOwner && CLOUD && <InviteMembers group={group} />}
      {isOwner && !CLOUD && candidates.length > 0 && (
        <div className="mt-4 flex gap-2">
          <NativeSelect aria-label="Perfil para adicionar" value={adding} onChange={(e) => setAdding(e.target.value)} className="flex-1">
            <option value="">Adicionar membro…</option>
            {candidates.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </NativeSelect>
          <Button variant="outline" onClick={add} disabled={!adding}>
            <UserPlus aria-hidden /> Adicionar
          </Button>
        </div>
      )}
      {isOwner && !CLOUD && candidates.length === 0 && (
        <p className="mt-4 text-sm text-muted-foreground">
          Para testar com outra pessoa, crie um perfil em{' '}
          <Link to="/configuracoes" className="text-primary underline">
            Configurações
          </Link>{' '}
          e adicione aqui. Na versão online, o convite será por e-mail.
        </p>
      )}
    </Panel>
  )
}

/** Grupos (RF-19, RF-34–36): sharing with simulated profiles while the app runs locally. */
export function GroupsPage() {
  const me = useSession((s) => s.activeProfileId)
  const groups = useMyGroups()
  const client = useQueryClient()
  const month = useUi((s) => s.month)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editing, setEditing] = useState<MyGroup | 'new' | null>(null)
  const group = groups.find((g) => g.id === selectedId) ?? groups[0]
  const isOwner = group?.owner_id === me

  async function removeGroup(g: MyGroup) {
    for (const m of g.members) await repositories.groupMembers.remove(m.id)
    await repositories.groups.remove(g.id)
    await invalidateGroups(client)
    setSelectedId(null)
    toast.success('Grupo excluído. Os lançamentos de cada um continuam com seus donos.')
  }

  async function leave(g: MyGroup) {
    const row = g.members.find((m) => m.profile_id === me)
    if (row) await repositories.groupMembers.remove(row.id)
    await invalidateGroups(client)
    setSelectedId(null)
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Grupos"
        description="Finanças compartilhadas com quem mora ou viaja com você. Cada um escolhe o que compartilha: lançamentos marcados com o grupo e contas compartilhadas."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Plus aria-hidden /> Novo grupo
          </Button>
        }
      />
      <ReceivedInvites />
      {groups.length === 0 ? (
        <EmptyState
          title="Você ainda não está em nenhum grupo"
          action={
            <Button onClick={() => setEditing('new')}>
              <Plus aria-hidden /> Criar grupo
            </Button>
          }
        >
          Crie um grupo como "Casa", defina como dividir (pela renda ou por percentual) e adicione os membros. {CLOUD
            ? 'Os membros entram por convite no e-mail deles e veem apenas o que for compartilhado com o grupo.'
            : 'Por enquanto, tudo roda neste navegador: os membros são outros perfis criados em Configurações.'}
        </EmptyState>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-2" role="tablist" aria-label="Seus grupos">
            {groups.map((g) => (
              <button
                key={g.id}
                role="tab"
                aria-selected={g.id === group?.id}
                onClick={() => setSelectedId(g.id)}
                className={cn('rounded-lg border px-3 py-1.5 text-sm font-medium', g.id === group?.id ? 'border-primary/30 bg-brand-soft text-primary' : 'bg-card hover:bg-muted')}
              >
                {g.name} <span className="font-normal text-muted-foreground">· {g.members.length}</span>
              </button>
            ))}
          </div>
          {group && (
            <div role="tabpanel" className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center gap-3">
                <MonthStepper />
                <span className="ml-auto flex gap-1">
                  {isOwner ? (
                    <>
                      <Button variant="outline" size="sm" onClick={() => setEditing(group)}>
                        <Pencil aria-hidden /> Editar grupo
                      </Button>
                      <Button variant="ghost" size="sm" onClick={() => removeGroup(group)}>
                        <Trash2 aria-hidden /> Excluir
                      </Button>
                    </>
                  ) : (
                    <Button variant="ghost" size="sm" onClick={() => leave(group)}>
                      Sair do grupo
                    </Button>
                  )}
                </span>
              </div>
              <div className="grid grid-cols-1 gap-4 xl:grid-cols-[1fr_22rem]">
                <GroupOverview group={group} month={month} />
                <div className="flex flex-col gap-4">
                  <Members group={group} isOwner={isOwner} />
                  <Panel title="Como compartilhar">
                    <ul className="list-disc space-y-1.5 pl-5 text-sm text-muted-foreground">
                      <li>
                        Num lançamento, abra "Mais opções" e escolha <strong className="font-medium text-foreground">{group.name}</strong>.
                      </li>
                      <li>
                        Em{' '}
                        <Link to="/contas" className="text-primary underline">
                          Contas
                        </Link>
                        , edite uma conta e marque o grupo: tudo o que passa por ela entra aqui.
                      </li>
                    </ul>
                  </Panel>
                </div>
              </div>
            </div>
          )}
        </>
      )}
      <Dialog open={editing !== null} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? 'Novo grupo' : 'Editar grupo'}</DialogTitle>
            <DialogDescription>A divisão vale para o orçamento do grupo e para cada gasto compartilhado.</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <GroupForm
              initial={editing === 'new' ? undefined : editing}
              onDone={(id) => {
                if (id) setSelectedId(id)
                setEditing(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
