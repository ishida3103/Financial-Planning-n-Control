import { Pencil, Plus, Trash2 } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { toast } from 'sonner'
import { CATEGORY_PALETTE } from '@/components/category-colors'
import { CATEGORY_ICONS, CategoryIcon } from '@/components/category-icon'
import { Field, NativeSelect } from '@/components/form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { useCollection, useCollectionMutations } from '@/data/hooks'
import type { Category, CategoryKind } from '@/domain/schemas'
import { cn } from '@/lib/utils'

const KIND_LABEL: Record<CategoryKind, string> = { expense: 'Gastos', income: 'Ganhos' }

function CategoryForm({ initial, kind, onDone }: { initial?: Category; kind: CategoryKind; onDone: () => void }) {
  const { data: categories = [] } = useCollection('categories')
  const { create, update } = useCollectionMutations('categories')
  const [name, setName] = useState(initial?.name ?? '')
  const [color, setColor] = useState<string>(initial?.color ?? CATEGORY_PALETTE[0].hex)
  const [icon, setIcon] = useState(initial?.icon ?? 'tag')
  const [parentId, setParentId] = useState<string>(initial?.parent_id ?? '')
  const [error, setError] = useState<string>()
  const parents = categories.filter((c) => c.kind === kind && !c.parent_id && c.id !== initial?.id)

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!name.trim()) return setError('Dê um nome à categoria.')
    const dup = categories.some((c) => c.kind === kind && c.id !== initial?.id && c.name.toLowerCase() === name.trim().toLowerCase())
    if (dup) return setError('Já existe uma categoria com esse nome.')
    const input = { name: name.trim(), kind, color, icon, parent_id: parentId || null }
    try {
      if (initial) await update.mutateAsync({ id: initial.id, patch: input })
      else await create.mutateAsync(input)
      toast.success(initial ? 'Categoria atualizada.' : 'Categoria criada.')
      onDone()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar.')
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-4" noValidate>
      <Field label="Nome" error={error}>
        {(p) => <Input {...p} value={name} onChange={(e) => setName(e.target.value)} autoFocus />}
      </Field>
      <Field label="Dentro de" hint="Opcional. Subcategorias somam no orçamento da categoria de cima.">
        {(p) => (
          <NativeSelect {...p} value={parentId} onChange={(e) => setParentId(e.target.value)}>
            <option value="">Nenhuma (categoria principal)</option>
            {parents.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </NativeSelect>
        )}
      </Field>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Cor</legend>
        <div className="flex flex-wrap gap-2">
          {CATEGORY_PALETTE.map((c) => (
            <label key={c.hex} className="cursor-pointer" title={c.name}>
              <input type="radio" name="color" value={c.hex} checked={color === c.hex} onChange={() => setColor(c.hex)} className="peer sr-only" />
              <span className="sr-only">{c.name}</span>
              <span
                aria-hidden
                className="block size-8 rounded-full ring-offset-2 peer-checked:ring-2 peer-checked:ring-foreground peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
                style={{ background: c.hex }}
              />
            </label>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend className="mb-2 text-sm font-medium">Ícone</legend>
        <div className="flex flex-wrap gap-1.5">
          {Object.entries(CATEGORY_ICONS).map(([key, { icon: Icon, label }]) => (
            <label key={key} className="cursor-pointer" title={label}>
              <input type="radio" name="icon" value={key} checked={icon === key} onChange={() => setIcon(key)} className="peer sr-only" />
              <span className="sr-only">{label}</span>
              <span
                aria-hidden
                className="grid size-9 place-items-center rounded-lg border text-muted-foreground peer-checked:border-primary peer-checked:bg-brand-soft peer-checked:text-primary peer-focus-visible:ring-2 peer-focus-visible:ring-ring"
              >
                <Icon className="size-4" />
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit">{initial ? 'Salvar alterações' : 'Criar categoria'}</Button>
      </DialogFooter>
    </form>
  )
}

export function CategoriesPage() {
  const { data: categories = [], isLoading } = useCollection('categories')
  const { remove } = useCollectionMutations('categories')
  const [kind, setKind] = useState<CategoryKind>('expense')
  const [editing, setEditing] = useState<Category | 'new' | null>(null)
  const ofKind = categories.filter((c) => c.kind === kind)
  const roots = ofKind.filter((c) => !c.parent_id).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  const children = (id: string) => ofKind.filter((c) => c.parent_id === id)

  function Row({ c, child = false }: { c: Category; child?: boolean }) {
    const hasChildren = children(c.id).length > 0
    return (
      <li className={cn('flex items-center gap-3 border-b py-3 pr-5 last:border-0', child ? 'pl-14' : 'pl-5')}>
        <CategoryIcon icon={c.icon} color={c.color} size={child ? 'sm' : 'md'} />
        <span className="flex-1 font-medium">{c.name}</span>
        <Button variant="ghost" size="icon" aria-label={`Editar ${c.name}`} onClick={() => setEditing(c)}>
          <Pencil />
        </Button>
        <Button
          variant="ghost"
          size="icon"
          aria-label={`Excluir ${c.name}`}
          disabled={hasChildren}
          title={hasChildren ? 'Exclua ou mova as subcategorias antes' : undefined}
          onClick={() => remove.mutate(c.id, { onSuccess: () => toast.success(`${c.name} excluída.`) })}
        >
          <Trash2 />
        </Button>
      </li>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <header className="flex flex-wrap items-end gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Categorias</h1>
          <p className="mt-1 text-sm text-muted-foreground">Organizam lançamentos e orçamento. A cor aparece sempre junto do nome.</p>
        </div>
        <Button className="ml-auto h-9 px-3.5" onClick={() => setEditing('new')}>
          <Plus aria-hidden />
          Nova categoria
        </Button>
      </header>

      <div role="tablist" aria-label="Tipo de categoria" className="inline-flex w-fit rounded-lg border bg-background p-1">
        {(Object.keys(KIND_LABEL) as CategoryKind[]).map((k) => (
          <button
            key={k}
            role="tab"
            type="button"
            aria-selected={kind === k}
            onClick={() => setKind(k)}
            className={cn(
              'rounded-md px-4 py-1.5 text-sm font-medium text-muted-foreground',
              kind === k && 'bg-brand-soft text-primary',
            )}
          >
            {KIND_LABEL[k]} <span className="tabular ml-1 text-xs">{categories.filter((c) => c.kind === k).length}</span>
          </button>
        ))}
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Carregando…</p>
      ) : roots.length === 0 ? (
        <div className="rounded-xl border border-dashed bg-card p-8 text-sm text-muted-foreground">
          Nenhuma categoria de {KIND_LABEL[kind].toLowerCase()}. Crie a primeira pelo botão acima.
        </div>
      ) : (
        <div role="tabpanel" aria-label={KIND_LABEL[kind]}>
        <ul className="rounded-xl border bg-card">
          {roots.map((c) => (
            <li key={c.id} className="border-b last:border-0">
              <ul>
                <Row c={c} />
                {children(c.id).map((s) => (
                  <Row key={s.id} c={s} child />
                ))}
              </ul>
            </li>
          ))}
        </ul>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{editing === 'new' ? `Nova categoria de ${KIND_LABEL[kind].toLowerCase()}` : 'Editar categoria'}</DialogTitle>
            <DialogDescription>Escolha uma cor e um ícone para reconhecer a categoria nos gráficos e listas.</DialogDescription>
          </DialogHeader>
          {editing !== null && (
            <CategoryForm
              key={editing === 'new' ? 'new' : editing.id}
              initial={editing === 'new' ? undefined : editing}
              kind={editing === 'new' ? kind : editing.kind}
              onDone={() => setEditing(null)}
            />
          )}
        </DialogContent>
      </Dialog>
    </div>
  )
}
