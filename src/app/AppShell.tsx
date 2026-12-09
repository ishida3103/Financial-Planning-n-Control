import { NavLink, Outlet } from 'react-router'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, SETTINGS_ITEM, type NavItem } from './nav'
import { ProfileSwitcher } from './ProfileSwitcher'
import { StorageWarning } from './StorageWarning'
import { ThemeToggle } from './ThemeToggle'
import { BACKEND } from '@/data/backend'
import { useRecurrenceSync } from '@/features/finance/useRecurrenceSync'
import { useIndexesSync } from '@/features/settings/useIndexesSync'
import { TransactionDialog } from '@/features/transactions/TransactionDialog'

function NavEntry({ item }: { item: NavItem }) {
  const Icon = item.icon
  return (
    <NavLink
      to={item.to}
      end={item.to === '/'}
      className={({ isActive }) =>
        cn(
          'flex h-9 items-center gap-3 rounded-lg px-3 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground',
          isActive && 'bg-brand-soft font-semibold text-primary hover:bg-brand-soft hover:text-primary',
        )
      }
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className="truncate">{item.label}</span>
    </NavLink>
  )
}

export function AppShell() {
  useRecurrenceSync()
  useIndexesSync()
  return (
    <div className="grid min-h-dvh grid-cols-1 lg:grid-cols-[232px_1fr]">
      <a
        href="#conteudo"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-3 focus:py-2"
      >
        Pular para o conteúdo
      </a>
      <aside className="sticky top-0 hidden h-dvh flex-col border-r bg-background px-3 py-5 lg:flex">
        <div className="flex items-center gap-2 px-3 pb-6">
          <span aria-hidden className="grid size-7 place-items-center rounded-lg bg-primary text-sm font-bold text-primary-foreground">
            T
          </span>
          <span className="text-lg font-bold tracking-tight">Trilha</span>
          <ThemeToggle className="ml-auto" />
        </div>
        <nav aria-label="Principal" className="flex flex-1 flex-col gap-5 overflow-y-auto">
          {NAV_GROUPS.map((group) => (
            <div key={group.title ?? 'root'} className="flex flex-col gap-0.5">
              {group.title && (
                <p className="px-3 pb-1 text-xs font-medium text-muted-foreground">{group.title}</p>
              )}
              {group.items.map((item) => (
                <NavEntry key={item.to} item={item} />
              ))}
            </div>
          ))}
        </nav>
        <div className="flex flex-col gap-2 border-t pt-3">
          <NavEntry item={SETTINGS_ITEM} />
          <ProfileSwitcher />
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <MobileBar />
        {BACKEND === 'local' && <StorageWarning />}
        <main id="conteudo" className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-8 sm:py-8">
          <Outlet />
          <TransactionDialog />
        </main>
      </div>
    </div>
  )
}

/** Desktop-first: below 1024px the sidebar collapses into a scrollable top bar. */
function MobileBar() {
  const items = [...NAV_GROUPS.flatMap((g) => g.items), SETTINGS_ITEM]
  return (
    <div className="sticky top-0 z-20 border-b bg-background lg:hidden">
      <div className="flex items-center justify-between px-4 pt-3">
        <span className="text-lg font-bold tracking-tight">Trilha</span>
        <ThemeToggle className="ml-auto" />
        <div className="ml-2 w-44">
          <ProfileSwitcher compact />
        </div>
      </div>
      <nav aria-label="Principal" className="flex gap-1 overflow-x-auto px-3 py-2">
        {items.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.to === '/'}
            className={({ isActive }) =>
              cn(
                'shrink-0 rounded-full px-3 py-1.5 text-sm text-muted-foreground',
                isActive && 'bg-brand-soft font-semibold text-primary',
              )
            }
          >
            {item.label}
          </NavLink>
        ))}
      </nav>
    </div>
  )
}
