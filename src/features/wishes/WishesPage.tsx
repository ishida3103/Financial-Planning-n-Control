import { ExternalLink, Pencil, Plus, ShoppingBag, Trash2, Undo2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { Field, NativeSelect } from '@/components/form'
import { Amount, EmptyState, PageHeader, Panel, Segmented } from '@/components/page'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCollection, useCollectionMutations } from '@/data/hooks'
import { money, parseAmount, toInputString } from '@/domain/money'
import type { WishItem, WishList } from '@/domain/schemas'
import { useFinance } from '@/features/finance/useFinance'
import { useMyGroups } from '@/features/groups/useMyGroups'
import { useEntryDialog } from '@/features/transactions/TransactionDialog'
import { cn } from '@/lib/utils'
import { ScenariosPanel } from './ScenariosPanel'

const PRIORITY = { high: 'Alta', medium: 'Média', low: 'Baixa' } as const

function ListForm({ initial, onDone }: { initial?: WishList; onDone: (id?: string) => void }) {
  const groups = useMyGroups()
  const { create, update } = useCollectionMutations('wishLists')
  const [name, setName] = useState(initial?.name ?? '')
  const [groupId, setGroupId] = useState(initial?.group_id ?? '')
  const [error, setError] = useState('')
  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Dê um nome à lista, por exemplo "Casa nova".')
    if (initial) {
      await update.mutateAsync({ id: initial.id, patch: { name: name.trim(), group_id: groupId || null } })
      onDone(initial.id)
    } else {
      const row = await create.mutateAsync({ name: name.trim(), group_id: groupId || null })
      onDone(row.id)
    }
  }
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={error}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Casa nova" autoFocus />}
      </Field>
      {groups.length > 0 && (
        <Field label="Grupo (opcional)" hint="Membros do grupo veem e editam a lista.">
          {(p) => (
            <NativeSelect {...p} value={groupId} onChange={(e) => setGroupId(e.target.value)}>
              <option value="">Só eu</option>
              {groups.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.name}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Criar lista'}</Button>
      </DialogFooter>
    </form>
  )
}

function ItemForm({ listId, initial, onDone }: { listId: string; initial?: WishItem; onDone: () => void }) {
  const { create, update } = useCollectionMutations('wishItems')
  const [name, setName] = useState(initial?.name ?? '')
  const [currency, setCurrency] = useState(initial?.currency ?? 'BRL')
  const [price, setPrice] = useState(initial ? toInputString(money(initial.price_minor, initial.currency)) : '')
  const [link, setLink] = useState(initial?.link ?? '')
  const [priority, setPriority] = useState<WishItem['priority']>(initial?.priority ?? 'medium')
  const [installments, setInstallments] = useState(initial?.installments ?? 1)
  const [errors, setErrors] = useState<Record<string, string>>({})
  async function submit(e: FormEvent) {
    e.preventDefault()
    const parsed = parseAmount(price, currency)
    const next: Record<string, string> = {}
    if (!name.trim()) next.name = 'Dê um nome ao item.'
    if (!parsed || parsed.amountMinor <= 0) next.price = 'Informe o preço, como 3.499,00.'
    if (link && !/^https?:\/\//.test(link)) next.link = 'Use um endereço completo, começando com https://'
    setErrors(next)
    if (Object.keys(next).length || !parsed) return
    const input = { list_id: listId, name: name.trim(), currency, price_minor: parsed.amountMinor, link, priority, installments }
    if (initial) await update.mutateAsync({ id: initial.id, patch: input })
    else await create.mutateAsync(input)
    onDone()
  }
  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Item" error={errors.name}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} placeholder="Sofá" autoFocus />}
      </Field>
      <div className="grid grid-cols-[7rem_1fr] gap-3">
        <Field label="Moeda">
          {(p) => (
            <NativeSelect {...p} value={currency} onChange={(e) => setCurrency(e.target.value)}>
              {['BRL', 'USD', 'EUR'].map((c) => (
                <option key={c}>{c}</option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Preço" error={errors.price}>
          {(p) => <Input {...p} inputMode="decimal" className="tabular text-right" value={price} onChange={(e) => setPrice(e.target.value)} placeholder="0,00" />}
        </Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Prioridade">
          {(p) => (
            <NativeSelect {...p} value={priority} onChange={(e) => setPriority(e.target.value as WishItem['priority'])}>
              {Object.entries(PRIORITY).map(([v, l]) => (
                <option key={v} value={v}>
                  {l}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
        <Field label="Pagamento previsto">
          {(p) => (
            <NativeSelect {...p} value={installments} onChange={(e) => setInstallments(Number(e.target.value))}>
              {[1, 2, 3, 4, 5, 6, 8, 10, 12, 18, 24].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'À vista' : `${n}×`}
                </option>
              ))}
            </NativeSelect>
          )}
        </Field>
      </div>
      <Field label="Link (opcional)" error={errors.link}>
        {(p) => <Input {...p} type="url" value={link} onChange={(e) => setLink(e.target.value)} placeholder="https://" />}
      </Field>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar' : 'Adicionar item'}</Button>
      </DialogFooter>
    </form>
  )
}

function WishLists() {
  const f = useFinance()
  const groups = useMyGroups()
  const { data: lists = [] } = useCollection('wishLists')
  const { data: items = [] } = useCollection('wishItems')
  const listMut = useCollectionMutations('wishLists')
  const itemMut = useCollectionMutations('wishItems')
  const openNew = useEntryDialog((s) => s.openNew)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [editingList, setEditingList] = useState<WishList | 'new' | null>(null)
  const [editingItem, setEditingItem] = useState<WishItem | 'new' | null>(null)
  const list = lists.find((l) => l.id === selectedId) ?? lists[0]
  const listItems = items.filter((i) => i.list_id === list?.id).sort((a, b) => Number(a.purchased) - Number(b.purchased) || ['high', 'medium', 'low'].indexOf(a.priority) - ['high', 'medium', 'low'].indexOf(b.priority))
  const brlOf = (i: WishItem) => f.toBrl(i.price_minor, i.currency) ?? 0
  const totalOf = (id: string, onlyOpen = false) => items.filter((i) => i.list_id === id && (!onlyOpen || !i.purchased)).reduce((s, i) => s + brlOf(i), 0)

  async function bought(i: WishItem) {
    await itemMut.update.mutateAsync({ id: i.id, patch: { purchased: true } })
    toast.success(`${i.name} marcado como comprado. Confira o lançamento.`)
    openNew({ kind: 'expense', description: i.name, amount_minor: i.price_minor, group_id: list?.group_id ?? null }, `Lançar compra: ${i.name}`)
  }

  return (
    <>
      {lists.length === 0 ? (
        <EmptyState
          title="Nenhuma lista ainda"
          action={
            <Button onClick={() => setEditingList('new')}>
              <Plus aria-hidden /> Criar lista
            </Button>
          }
        >
          Junte o que você quer comprar, com preço e forma de pagamento. Depois simule nos cenários o efeito no seu saldo.
        </EmptyState>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[16rem_1fr]">
          <nav aria-label="Listas de desejos" className="flex flex-col gap-1">
            {lists.map((l) => (
              <button
                key={l.id}
                type="button"
                aria-current={l.id === list?.id ? 'true' : undefined}
                onClick={() => setSelectedId(l.id)}
                className={cn('flex items-center justify-between rounded-lg px-3 py-2 text-left text-sm', l.id === list?.id ? 'bg-brand-soft text-primary' : 'hover:bg-muted')}
              >
                <span className="truncate font-medium">{l.name}</span>
                <Amount minor={totalOf(l.id, true)} className="text-xs text-muted-foreground" />
              </button>
            ))}
            <Button variant="ghost" className="justify-start" onClick={() => setEditingList('new')}>
              <Plus aria-hidden /> Nova lista
            </Button>
          </nav>
          {list && (
            <Panel
              title={
                <span>
                  {list.name}
                  {list.group_id && <span className="ml-2 text-sm font-normal text-muted-foreground">· {groups.find((g) => g.id === list.group_id)?.name ?? 'Grupo'}</span>}
                </span>
              }
              action={
                <span className="flex">
                  <Button variant="ghost" size="icon" aria-label={`Editar lista ${list.name}`} onClick={() => setEditingList(list)}>
                    <Pencil />
                  </Button>
                  <Button
                    variant="ghost"
                    size="icon"
                    aria-label={`Excluir lista ${list.name}`}
                    onClick={async () => {
                      await itemMut.removeMany.mutateAsync(listItems.map((i) => i.id))
                      await listMut.remove.mutateAsync(list.id)
                      setSelectedId(null)
                      toast.success('Lista excluída.')
                    }}
                  >
                    <Trash2 />
                  </Button>
                </span>
              }
            >
              <dl className="mb-4 flex flex-wrap gap-x-8 gap-y-1 text-sm">
                <div>
                  <dt className="text-muted-foreground">Total da lista</dt>
                  <dd className="tabular text-lg font-semibold">
                    <Amount minor={totalOf(list.id)} />
                  </dd>
                </div>
                <div>
                  <dt className="text-muted-foreground">Falta comprar</dt>
                  <dd className="tabular text-lg font-semibold">
                    <Amount minor={totalOf(list.id, true)} />
                  </dd>
                </div>
              </dl>
              {listItems.length === 0 ? (
                <p className="text-sm text-muted-foreground">Lista vazia.</p>
              ) : (
                <ul className="divide-y">
                  {listItems.map((i) => (
                    <li key={i.id} className={cn('flex flex-wrap items-center gap-3 py-2.5', i.purchased && 'text-muted-foreground')}>
                      <span className="min-w-0 flex-1">
                        <span className={cn('font-medium', i.purchased && 'line-through')}>{i.name}</span>
                        <span className="block text-sm text-muted-foreground">
                          Prioridade {PRIORITY[i.priority].toLowerCase()} · {i.installments === 1 ? 'à vista' : `${i.installments}×`}
                          {i.purchased && ' · comprado'}
                        </span>
                      </span>
                      {i.link && (
                        <a href={i.link} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 text-sm text-primary hover:underline">
                          Ver loja <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                      )}
                      <span className="text-right">
                        <Amount minor={i.price_minor} currency={i.currency} className="font-medium" />
                        {i.currency !== 'BRL' && (
                          <span className="block text-xs">
                            <Amount minor={brlOf(i)} />
                          </span>
                        )}
                      </span>
                      <span className="flex">
                        {i.purchased ? (
                          <Button variant="ghost" size="icon" aria-label={`Desmarcar ${i.name} como comprado`} onClick={() => itemMut.update.mutate({ id: i.id, patch: { purchased: false } })}>
                            <Undo2 />
                          </Button>
                        ) : (
                          <Button variant="outline" size="sm" onClick={() => bought(i)}>
                            <ShoppingBag aria-hidden /> Comprei
                          </Button>
                        )}
                        <Button variant="ghost" size="icon" aria-label={`Editar ${i.name}`} onClick={() => setEditingItem(i)}>
                          <Pencil />
                        </Button>
                        <Button variant="ghost" size="icon" aria-label={`Excluir ${i.name}`} onClick={() => itemMut.remove.mutate(i.id)}>
                          <Trash2 />
                        </Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              <Button variant="outline" size="sm" className="mt-3" onClick={() => setEditingItem('new')}>
                <Plus aria-hidden /> Adicionar item
              </Button>
            </Panel>
          )}
        </div>
      )}
      <Dialog open={editingList !== null} onOpenChange={(o) => !o && setEditingList(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingList === 'new' ? 'Nova lista de desejos' : 'Editar lista'}</DialogTitle>
            <DialogDescription>Uma lista por objetivo: casa nova, presentes, eletrônicos.</DialogDescription>
          </DialogHeader>
          {editingList !== null && (
            <ListForm
              initial={editingList === 'new' ? undefined : editingList}
              onDone={(id) => {
                if (id) setSelectedId(id)
                setEditingList(null)
              }}
            />
          )}
        </DialogContent>
      </Dialog>
      <Dialog open={editingItem !== null} onOpenChange={(o) => !o && setEditingItem(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editingItem === 'new' ? 'Novo item' : 'Editar item'}</DialogTitle>
            <DialogDescription>O pagamento previsto é usado ao simular a compra num cenário.</DialogDescription>
          </DialogHeader>
          {editingItem !== null && list && <ItemForm listId={list.id} initial={editingItem === 'new' ? undefined : editingItem} onDone={() => setEditingItem(null)} />}
        </DialogContent>
      </Dialog>
    </>
  )
}

export function WishesPage() {
  const [tab, setTab] = useState<'lists' | 'scenarios'>('lists')
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Desejos e cenários" description="O que você quer comprar e o que acontece com o saldo se comprar. Cenários nunca mexem nos dados reais." />
      <Segmented
        label="Seção"
        value={tab}
        options={[
          { value: 'lists', label: 'Listas de desejos' },
          { value: 'scenarios', label: 'Cenários' },
        ]}
        onChange={setTab}
      />
      {tab === 'lists' ? <WishLists /> : <ScenariosPanel />}
    </div>
  )
}
