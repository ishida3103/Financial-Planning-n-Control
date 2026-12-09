import { store } from '.'

/** Everything still kept in this browser from the local (MVP) version. */
export function browserCollections(): Record<string, unknown[]> {
  const out: Record<string, unknown[]> = {}
  for (const name of store.collections()) out[name] = store.read(name)
  return out
}

/** Removes the local copy after it is safe in the cloud: financial data should not linger in localStorage. */
export function clearBrowserData() {
  for (const name of store.collections()) store.removeCollection(name)
  window.localStorage.removeItem('fpc:session')
}
