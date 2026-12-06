import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AppShell } from '@/app/AppShell'
import { ComingSoonPage } from '@/app/ComingSoonPage'
import { ALL_NAV_ITEMS } from '@/app/nav'
import { Toaster } from '@/components/ui/sonner'
import { useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { AccountsPage } from '@/features/accounts/AccountsPage'
import { CategoriesPage } from '@/features/categories/CategoriesPage'
import { DashboardPage } from '@/features/dashboard/DashboardPage'
import { WelcomePage } from '@/features/profiles/WelcomePage'
import { SettingsPage } from '@/features/settings/SettingsPage'
import { CardsPage } from '@/features/cards/CardsPage'
import { BudgetPage } from '@/features/budget/BudgetPage'
import { DebtsPage } from '@/features/debts/DebtsPage'
import { GroupsPage } from '@/features/groups/GroupsPage'
import { TripsPage } from '@/features/trips/TripsPage'
import { GoalsPage } from '@/features/goals/GoalsPage'
import { InvestmentsPage } from '@/features/investments/InvestmentsPage'
import { ReportsPage } from '@/features/reports/ReportsPage'
import { WishesPage } from '@/features/wishes/WishesPage'
import { RecurrencesPage } from '@/features/recurrences/RecurrencesPage'
import { ImportPage } from '@/features/transactions/ImportPage'
import { TransactionsPage } from '@/features/transactions/TransactionsPage'

const queryClient = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } })

const READY: Record<string, React.ReactNode> = {
  '/': <DashboardPage />,
  '/lancamentos': <TransactionsPage />,
  '/contas': <AccountsPage />,
  '/cartoes': <CardsPage />,
  '/recorrencias': <RecurrencesPage />,
  '/categorias': <CategoriesPage />,
  '/orcamento': <BudgetPage />,
  '/desejos': <WishesPage />,
  '/relatorios': <ReportsPage />,
  '/investimentos': <InvestmentsPage />,
  '/metas': <GoalsPage />,
  '/dividas': <DebtsPage />,
  '/grupos': <GroupsPage />,
  '/viagens': <TripsPage />,
  '/configuracoes': <SettingsPage />,
}

const router = createBrowserRouter([
  {
    path: '/',
    element: <AppShell />,
    children: [
      ...ALL_NAV_ITEMS.map((item) => ({
        index: item.to === '/',
        path: item.to === '/' ? undefined : item.to.slice(1),
        element: READY[item.to] ?? <ComingSoonPage item={item} />,
      })),
      { path: 'lancamentos/importar', element: <ImportPage /> },
    ],
  },
  { path: '*', element: <AppShell /> },
])

/** No active (or a deleted) profile → welcome screen; every owned query needs a profile (ADR-07). */
function Gate() {
  const activeId = useSession((s) => s.activeProfileId)
  const { data: profiles, isLoading } = useCollection('profiles')
  if (isLoading) return null
  if (!activeId || !profiles?.some((p) => p.id === activeId)) return <WelcomePage />
  return <RouterProvider router={router} />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Gate />
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  )
}
