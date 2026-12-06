import { Check } from 'lucide-react'
import { Link } from 'react-router'
import { Button } from '@/components/ui/button'
import { useCollection } from '@/data/hooks'
import type { NavItem } from './nav'

const PHASE_SCOPE: Record<number, { when: string; scope: string }> = {
  1: { when: 'na próxima etapa', scope: 'lançamentos, importação de extratos (OFX, CSV, Excel), cartões e faturas, recorrências' },
  2: { when: 'logo depois dos lançamentos', scope: 'orçamento por categoria, planejado x real, desejos e simulação de cenários' },
  3: { when: 'depois do orçamento', scope: 'investimentos em várias moedas, cofrinhos e metas, financiamentos e empréstimos' },
  4: { when: 'na última etapa desta versão', scope: 'grupos com divisão proporcional, visão consolidada e viagens' },
}

/** Placeholder for screens of later MVP phases: says what comes, when, and what is already ready for it. */
export function ComingSoonPage({ item }: { item: NavItem }) {
  const Icon = item.icon
  const { data: accounts = [] } = useCollection('accounts')
  const { data: categories = [] } = useCollection('categories')
  const activeAccounts = accounts.filter((a) => !a.archived).length

  return (
    <div className="mx-auto flex max-w-xl flex-col items-start gap-4 py-16">
      <span className="grid size-12 place-items-center rounded-xl bg-brand-soft text-primary">
        <Icon className="size-6" aria-hidden />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">{item.label}</h1>
      <p className="rounded-full bg-muted px-3 py-1 text-sm font-medium">Em construção</p>
      <p className="text-muted-foreground">
        Esta tela chega {PHASE_SCOPE[item.phase].when}, junto com {PHASE_SCOPE[item.phase].scope}.
      </p>

      <div className="w-full rounded-xl border bg-card p-5">
        <h2 className="mb-3 text-sm font-semibold">O que já está pronto para ela</h2>
        <ul className="flex flex-col gap-2 text-sm">
          <li className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              {activeAccounts > 0 && <Check className="size-4 text-positive" aria-hidden />}
              {activeAccounts > 0
                ? `${activeAccounts} ${activeAccounts === 1 ? 'conta cadastrada' : 'contas cadastradas'}`
                : 'Nenhuma conta cadastrada ainda'}
            </span>
            <Link to="/contas" className="font-medium text-primary hover:underline">
              {activeAccounts > 0 ? 'Ver contas' : 'Cadastrar conta'}
            </Link>
          </li>
          <li className="flex items-center justify-between gap-3">
            <span className="flex items-center gap-2">
              {categories.length > 0 && <Check className="size-4 text-positive" aria-hidden />}
              {categories.length} {categories.length === 1 ? 'categoria' : 'categorias'}
            </span>
            <Link to="/categorias" className="font-medium text-primary hover:underline">
              Ver categorias
            </Link>
          </li>
        </ul>
      </div>
      <Button nativeButton={false} render={<Link to="/" />} variant="outline">
        Voltar ao Painel
      </Button>
    </div>
  )
}
