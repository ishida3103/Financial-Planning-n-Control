import { z } from 'zod'
import { SCHEMA_VERSION, type LocalStore } from './local/storage'

export const BACKUP_FORMAT = 'trilha-backup'

const BackupFileSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  schemaVersion: z.number().int(),
  exportedAt: z.string(),
  collections: z.record(z.string(), z.array(z.unknown())),
})
export type BackupFile = z.infer<typeof BackupFileSchema>

export function exportBackup(store: LocalStore, exportedAt = new Date().toISOString()): BackupFile {
  const collections: Record<string, unknown[]> = {}
  for (const name of store.collections()) collections[name] = store.read(name)
  store.setMeta({ lastBackupAt: exportedAt })
  return { format: BACKUP_FORMAT, schemaVersion: SCHEMA_VERSION, exportedAt, collections }
}

export function parseBackupFile(text: string): BackupFile {
  let raw: unknown
  try {
    raw = JSON.parse(text)
  } catch {
    throw new Error('Este arquivo não é um backup do Trilha (JSON inválido).')
  }
  const parsed = BackupFileSchema.safeParse(raw)
  if (!parsed.success) throw new Error('Este arquivo não é um backup do Trilha.')
  if (parsed.data.schemaVersion > SCHEMA_VERSION) {
    throw new Error(
      `Este backup é de uma versão mais nova do Trilha (versão ${parsed.data.schemaVersion}). Atualize o app antes de importar.`,
    )
  }
  return parsed.data
}

/** Replaces all local data with the backup's content (mode "replace"). */
export function importBackup(store: LocalStore, file: BackupFile): { collections: number; rows: number } {
  for (const name of store.collections()) store.removeCollection(name)
  let rows = 0
  for (const [name, list] of Object.entries(file.collections)) {
    store.write(name, list)
    rows += list.length
  }
  return { collections: Object.keys(file.collections).length, rows }
}

export function backupFileName(date = new Date()): string {
  return `trilha-backup-${date.toISOString().slice(0, 10)}.json`
}
