import { useQueryClient } from '@tanstack/react-query'
import { Check, ChevronsUpDown, LogOut, Settings, UserPlus } from 'lucide-react'
import { useNavigate } from 'react-router'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { BACKEND } from '@/data/backend'
import { signOut, useAuth } from '@/features/auth/auth-store'
import { cn } from '@/lib/utils'

export function Avatar({ name, className }: { name: string; className?: string }) {
  const initials = name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase())
    .join('')
  return (
    <span
      aria-hidden
      className={cn('grid size-7 shrink-0 place-items-center rounded-full bg-brand-soft text-xs font-semibold text-primary', className)}
    >
      {initials || '?'}
    </span>
  )
}

/** Cloud: the signed-in account, with a way out. Local: the simulated profile switcher (ADR-07). */
export function ProfileSwitcher({ compact = false }: { compact?: boolean }) {
  return BACKEND === 'supabase' ? <AccountMenu compact={compact} /> : <LocalProfileSwitcher compact={compact} />
}

function AccountMenu({ compact }: { compact: boolean }) {
  const { data: profiles = [] } = useCollection('profiles')
  const activeId = useSession((s) => s.activeProfileId)
  const email = useAuth((s) => s.session?.user.email ?? '')
  const navigate = useNavigate()
  const name = profiles.find((p) => p.id === activeId)?.name ?? email
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${name}, menu da conta`}
        className={cn('flex w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-muted', compact ? 'h-9' : 'h-11')}
      >
        <Avatar name={name} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{name}</span>
          {!compact && <span className="block truncate text-xs text-muted-foreground">{email}</span>}
        </span>
        <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={compact ? 'bottom' : 'top'} align="start" className="w-60">
        <DropdownMenuItem onClick={() => navigate('/configuracoes#conta')}>
          <Settings className="size-4" aria-hidden />
          Minha conta
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut className="size-4" aria-hidden />
          Sair
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

function LocalProfileSwitcher({ compact }: { compact: boolean }) {
  const { data: profiles = [] } = useCollection('profiles')
  const activeId = useSession((s) => s.activeProfileId)
  const setActive = useSession((s) => s.setActiveProfile)
  const client = useQueryClient()
  const navigate = useNavigate()
  const active = profiles.find((p) => p.id === activeId)

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${active?.name ?? "Sem perfil"}, trocar perfil`}
        className={cn(
          'flex w-full items-center gap-2 rounded-lg px-2 text-left text-sm hover:bg-muted',
          compact ? 'h-9' : 'h-11',
        )}
      >
        <Avatar name={active?.name ?? '?'} />
        <span className="min-w-0 flex-1">
          <span className="block truncate font-medium">{active?.name ?? 'Sem perfil'}</span>
          {!compact && <span className="block text-xs text-muted-foreground">Trocar perfil</span>}
        </span>
        <ChevronsUpDown className="size-4 text-muted-foreground" aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent side={compact ? 'bottom' : 'top'} align="start" className="w-60">
        <DropdownMenuGroup>
          <DropdownMenuLabel>Perfis neste navegador</DropdownMenuLabel>
          {profiles.map((p) => (
            <DropdownMenuItem
              key={p.id}
              onClick={() => {
                setActive(p.id)
                client.invalidateQueries()
              }}
            >
              <Avatar name={p.name} className="size-6" />
              <span className="flex-1 truncate">{p.name}</span>
              {p.id === activeId && <Check className="size-4 text-primary" aria-label="Ativo" />}
            </DropdownMenuItem>
          ))}
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => navigate('/configuracoes#perfis')}>
          <UserPlus className="size-4" aria-hidden />
          Criar outro perfil
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
