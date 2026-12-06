import { beforeEach, describe, expect, it } from 'vitest'
import { createLocalStore } from './local/storage'
import { BACKUP_FORMAT, exportBackup, importBackup, parseBackupFile } from './backup'

beforeEach(() => window.localStorage.clear())

describe('backup (F-20, RF-61)', () => {
  it('round-trips every collection without loss', () => {
    const store = createLocalStore(window.localStorage)
    store.write('profiles', [{ id: 'p1', name: 'Lucas' }])
    store.write('accounts', [{ id: 'a1', owner_id: 'p1', name: 'Inter' }, { id: 'a2', owner_id: 'p1', name: 'C6' }])

    const file = exportBackup(store, '2026-12-06T12:00:00.000Z')
    expect(file.format).toBe(BACKUP_FORMAT)
    expect(store.meta().lastBackupAt).toBe('2026-12-06T12:00:00.000Z')

    window.localStorage.clear()
    const fresh = createLocalStore(window.localStorage)
    const summary = importBackup(fresh, parseBackupFile(JSON.stringify(file)))
    expect(summary).toEqual({ collections: 2, rows: 3 })
    expect(fresh.read('accounts')).toEqual([
      { id: 'a1', owner_id: 'p1', name: 'Inter' },
      { id: 'a2', owner_id: 'p1', name: 'C6' },
    ])
    expect(fresh.read('profiles')).toEqual([{ id: 'p1', name: 'Lucas' }])
  })

  it('replaces existing data on import', () => {
    const store = createLocalStore(window.localStorage)
    store.write('accounts', [{ id: 'old' }])
    store.write('categories', [{ id: 'gone' }])
    importBackup(store, {
      format: BACKUP_FORMAT,
      schemaVersion: 1,
      exportedAt: '2026-12-06T12:00:00.000Z',
      collections: { accounts: [{ id: 'new' }] },
    })
    expect(store.read('accounts')).toEqual([{ id: 'new' }])
    expect(store.read('categories')).toEqual([])
  })

  it('rejects files from an unknown schema version or another app', () => {
    expect(() =>
      parseBackupFile(JSON.stringify({ format: BACKUP_FORMAT, schemaVersion: 99, exportedAt: 'x', collections: {} })),
    ).toThrow(/versão/i)
    expect(() => parseBackupFile('{"hello":1}')).toThrow(/não é um backup/i)
    expect(() => parseBackupFile('not json')).toThrow(/não é um backup/i)
  })
})
