import { create } from 'zustand'
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import type { Transaction } from '@/domain/schemas'
import { TransactionForm, type TransactionDefaults } from './TransactionForm'

interface EntryState {
  open: boolean
  initial?: Transaction
  defaults?: TransactionDefaults
  title?: string
  /** Called with the lançamentos created by a new entry (several when split in installments). */
  onSaved?: (rows: Transaction[]) => void | Promise<void>
  openNew: (defaults?: TransactionDefaults, title?: string, onSaved?: (rows: Transaction[]) => void | Promise<void>) => void
  openEdit: (t: Transaction) => void
  close: () => void
}

/** One lançamento dialog for the whole app: any screen can open it with context-specific defaults. */
export const useEntryDialog = create<EntryState>()((set) => ({
  open: false,
  openNew: (defaults, title, onSaved) => set({ open: true, initial: undefined, defaults, title, onSaved }),
  openEdit: (initial) => set({ open: true, initial, defaults: undefined, title: 'Editar lançamento', onSaved: undefined }),
  close: () => set({ open: false }),
}))

export function TransactionDialog() {
  const { open, initial, defaults, title, onSaved, close } = useEntryDialog()
  return (
    <Dialog open={open} onOpenChange={(o) => !o && close()}>
      <DialogContent className="max-h-[92dvh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title ?? 'Novo lançamento'}</DialogTitle>
          <DialogDescription>
            {initial?.installment
              ? `Parcela ${initial.installment.number} de ${initial.installment.total}: as alterações valem só para esta parcela.`
              : 'Gastos e ganhos mexem no saldo quando realizados. Transferências só movem dinheiro entre contas.'}
          </DialogDescription>
        </DialogHeader>
        {open && <TransactionForm key={initial?.id ?? JSON.stringify(defaults ?? {})} initial={initial} defaults={defaults} onSaved={onSaved} onDone={close} />}
      </DialogContent>
    </Dialog>
  )
}
