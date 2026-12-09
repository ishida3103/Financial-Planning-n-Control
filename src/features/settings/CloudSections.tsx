import { useQueryClient } from '@tanstack/react-query'
import { Download, LogOut, ShieldCheck, Upload } from 'lucide-react'
import { useMemo, useRef, useState, type ReactNode } from 'react'
import { toast } from 'sonner'
import { NativeSelect } from '@/components/form'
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
import { COLLECTIONS, repositories, type Repositories } from '@/data'
import { BACKUP_FORMAT, backupFileName, parseBackupFile, type BackupFile } from '@/data/backup'
import { existingCategories, existingIds, localProfiles, planCloudImport, planSize, runCloudImport } from '@/data/cloud-import'
import { SCHEMA_VERSION } from '@/data/local/storage'
import { supabase } from '@/data/supabase/client'
import { toDataError } from '@/data/supabase/repository'
import { browserCollections, clearBrowserData } from '@/data/browser-data'
import { signOut, useAuth } from '@/features/auth/auth-store'

type SectionComponent = (props: { id: string; title: string; description: string; children: ReactNode }) => ReactNode

/** Everything this user owns in the cloud, in the same format as the local backup (portability, LGPD art. 18). */
async function exportCloudBackup(): Promise<BackupFile> {
  const collections: Record<string, unknown[]> = {}
  for (const [key, name] of Object.entries(COLLECTIONS) as [keyof Repositories, string][]) collections[name] = await repositories[key].list()
  const uid = useAuth.getState().session?.user.id
  collections.profiles = collections.profiles.filter((p) => (p as { id: string }).id === uid)
  // Group memberships list other people's ids; only the user's own rows go into their file.
  collections.group_members = collections.group_members.filter((m) => (m as { profile_id: string }).profile_id === uid)
  return { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt: new Date().toISOString(), collections }
}

function download(file: BackupFile) {
  const blob = new Blob([JSON.stringify(file, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = backupFileName()
  a.click()
  URL.revokeObjectURL(url)
}

/** Merges a set of collections (browser data or a backup file) into the account; existing ids are kept as they are. */
function ImportDialog({
  collections,
  title,
  onClose,
  afterImport,
}: {
  collections: Record<string, unknown[]> | null
  title: string
  onClose: () => void
  afterImport?: () => void
}) {
  const client = useQueryClient()
  const profiles = useMemo(() => (collections ? localProfiles(collections) : []), [collections])
  const [source, setSource] = useState('')
  const chosen = profiles.find((p) => p.id === source) ?? profiles[0]
  const [busy, setBusy] = useState<string | null>(null)

  return (
    <AlertDialog open={collections !== null} onOpenChange={(o) => !o && !busy && onClose()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>
            Os registros entram na sua conta; os que já existem nela ficam como estão. Grupos vêm sem os membros simulados.
          </AlertDialogDescription>
        </AlertDialogHeader>
        {profiles.length > 1 && (
          <NativeSelect aria-label="Perfil de origem" value={chosen?.id ?? ''} onChange={(e) => setSource(e.target.value)}>
            {profiles.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name} · {p.rows} registros
              </option>
            ))}
          </NativeSelect>
        )}
        {!chosen && <p className="text-sm text-negative">Nenhum perfil encontrado nesses dados.</p>}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={!!busy}>Cancelar</AlertDialogCancel>
          <AlertDialogAction
            disabled={!chosen || !!busy}
            onClick={async (e) => {
              e.preventDefault()
              if (!collections || !chosen) return
              try {
                setBusy('Conferindo…')
                const plan = planCloudImport(collections, chosen.id, await existingIds(), await existingCategories())
                const sent = planSize(plan) ? await runCloudImport(plan, (d, t) => setBusy(`Enviando ${d} de ${t}…`)) : 0
                await client.invalidateQueries()
                toast.success(sent ? `${sent} registros adicionados à sua conta.` : 'Nada novo: tudo já estava na sua conta.')
                afterImport?.()
                onClose()
              } catch (err) {
                toast.error(err instanceof Error ? err.message : 'Não foi possível importar. Tente de novo: o envio continua de onde parou.')
              } finally {
                setBusy(null)
              }
            }}
          >
            {busy ?? 'Adicionar à minha conta'}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function AccountSection({ Section }: { Section: SectionComponent }) {
  const email = useAuth((s) => s.session?.user.email)
  const [confirming, setConfirming] = useState(false)
  const [typed, setTyped] = useState('')

  return (
    <Section id="conta" title="Sua conta" description="Login com senha e código do autenticador. A sessão termina após 15 minutos sem uso.">
      <div className="grid gap-4 rounded-xl border bg-card p-5">
        <dl className="grid gap-4 text-sm sm:grid-cols-2">
          <div>
            <dt className="text-muted-foreground">E-mail</dt>
            <dd className="mt-0.5 font-medium break-all">{email}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Segundo fator</dt>
            <dd className="mt-0.5 flex items-center gap-1 font-medium">
              <ShieldCheck className="size-4 text-primary" aria-hidden /> Autenticador ativo
            </dd>
          </div>
        </dl>
        <div className="flex flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={async () => {
              await supabase().auth.signOut({ scope: 'global' })
              await signOut()
            }}
          >
            <LogOut aria-hidden /> Sair de todos os dispositivos
          </Button>
          <Button variant="ghost" className="text-negative" onClick={() => setConfirming(true)}>
            Excluir minha conta
          </Button>
        </div>
      </div>
      <AlertDialog open={confirming} onOpenChange={(o) => !o && (setConfirming(false), setTyped(''))}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a conta e todos os dados?</AlertDialogTitle>
            <AlertDialogDescription>
              Apaga para sempre seu login, lançamentos, contas, cartões, metas, investimentos e os grupos que você criou. Não dá para desfazer. Baixe
              um backup antes. Para confirmar, digite EXCLUIR.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <Input aria-label="Digite EXCLUIR para confirmar" value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" />
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={typed !== 'EXCLUIR'}
              onClick={async () => {
                const { error } = await supabase().rpc('delete_my_account')
                if (error) return void toast.error(toDataError(error).message)
                clearBrowserData()
                await signOut()
              }}
            >
              Excluir para sempre
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Section>
  )
}

/** Leftover data from the local version, still sitting unprotected in this browser. */
export function BrowserDataSection({ Section }: { Section: SectionComponent }) {
  const [collections, setCollections] = useState(browserCollections)
  const [importing, setImporting] = useState<Record<string, unknown[]> | null>(null)
  const rows = Object.values(collections).reduce((sum, list) => sum + list.length, 0)
  if (!rows) return null
  return (
    <Section
      id="dados-locais"
      title="Dados deste navegador"
      description="Da versão local do Trilha. Ficam sem senha no navegador: leve para a sua conta e apague a cópia."
    >
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card p-5">
        <p className="w-full text-sm">{rows} registros guardados neste navegador.</p>
        <Button onClick={() => setImporting(collections)}>
          <Upload aria-hidden /> Levar para a minha conta
        </Button>
        <Button
          variant="outline"
          onClick={() => {
            clearBrowserData()
            setCollections({})
            toast.success('Cópia local apagada.')
          }}
        >
          Apagar a cópia deste navegador
        </Button>
      </div>
      <ImportDialog collections={importing} title="Levar os dados deste navegador para a sua conta?" onClose={() => setImporting(null)} />
    </Section>
  )
}

export function CloudBackupSection({ Section }: { Section: SectionComponent }) {
  const fileInput = useRef<HTMLInputElement>(null)
  const [pending, setPending] = useState<BackupFile | null>(null)
  const [busy, setBusy] = useState(false)

  async function pick(file: File | undefined) {
    if (!file) return
    try {
      if (file.size > 20 * 1024 * 1024) throw new Error('Arquivo grande demais para um backup do Trilha (máximo 20 MB).')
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
      description="Seus dados ficam no banco da sua conta. Baixe uma cópia quando quiser: o arquivo não tem senha, guarde em lugar seguro."
    >
      <div className="flex flex-wrap gap-2 rounded-xl border bg-card p-5">
        <Button
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            try {
              download(await exportCloudBackup())
              toast.success('Backup baixado.')
            } catch (err) {
              toast.error(err instanceof Error ? err.message : 'Não foi possível gerar o backup.')
            } finally {
              setBusy(false)
            }
          }}
        >
          <Download aria-hidden /> {busy ? 'Gerando…' : 'Baixar backup'}
        </Button>
        <Button variant="outline" onClick={() => fileInput.current?.click()}>
          <Upload aria-hidden /> Importar de um arquivo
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
      <ImportDialog collections={pending?.collections ?? null} title="Adicionar o backup à sua conta?" onClose={() => setPending(null)} />
    </Section>
  )
}
