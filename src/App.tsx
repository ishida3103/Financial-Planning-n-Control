import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { AppShell } from '@/app/AppShell'
import { ComingSoonPage } from '@/app/ComingSoonPage'
import { ALL_NAV_ITEMS } from '@/app/nav'
import { Toaster } from '@/components/ui/sonner'
import { useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { BACKEND, supabaseConfigError } from '@/data/backend'
import { startAuth, useAuth } from '@/features/auth/auth-store'
import { ConfigErrorScreen, MfaChallengeScreen, MfaEnrollScreen, NewPasswordScreen, SignedOutScreen } from '@/features/auth/AuthScreens'
import { CloudSetupScreen } from '@/features/auth/CloudSetup'
import { useIdleLogout } from '@/features/auth/useIdleLogout'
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

/** The app lives under /app; "/" is the landing page (docs/landing.md, public/_redirects). */
const APP_BASE = '/app'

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
], { basename: APP_BASE })

/** Local mode (tests, offline dev): no active (or a deleted) profile → welcome screen (ADR-07). */
function LocalGate() {
  const activeId = useSession((s) => s.activeProfileId)
  const { data: profiles, isLoading } = useCollection('profiles')
  if (isLoading) return null
  if (!activeId || !profiles?.some((p) => p.id === activeId)) return <WelcomePage />
  return <RouterProvider router={router} />
}

/**
 * Cloud mode (ADR-14): password → TOTP code (aal2) → own profile → app. Nothing below `ready` runs a data query.
 */
function CloudGate() {
  const status = useAuth((s) => s.status)
  const recovering = useAuth((s) => s.recovering)
  useIdleLogout(status === 'ready')
  if (status === 'loading') return null
  if (status === 'signedOut') return <SignedOutScreen />
  if (status === 'enroll') return <MfaEnrollScreen />
  if (status === 'challenge') return <MfaChallengeScreen />
  if (recovering) return <NewPasswordScreen />
  return <CloudProfileGate />
}

function CloudProfileGate() {
  const uid = useAuth((s) => s.session?.user.id)
  const { data: profiles, isLoading, error } = useCollection('profiles')
  if (isLoading) return null
  if (error) return <ConfigErrorScreen message={error.message} />
  if (!profiles?.some((p) => p.id === uid)) return <CloudSetupScreen />
  return <RouterProvider router={router} />
}

const configError = supabaseConfigError()
if (BACKEND === 'supabase' && !configError) startAuth()

function Gate() {
  if (BACKEND === 'local') return <LocalGate />
  if (configError) return <ConfigErrorScreen message={configError} />
  return <CloudGate />
}

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <Gate />
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  )
}
