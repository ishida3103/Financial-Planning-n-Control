import { useMemo } from 'react'
import { useAllProfilesCollection } from '@/data/hooks'
import { useSession } from '@/data/session'
import { useMyGroups } from '@/features/groups/useMyGroups'

/** Trips the active profile created plus those of groups it belongs to (RF-50). */
export function useMyTrips() {
  const me = useSession((s) => s.activeProfileId)
  const groups = useMyGroups()
  const { data: trips = [] } = useAllProfilesCollection('trips')
  return useMemo(() => {
    const mine = new Set(groups.map((g) => g.id))
    return trips.filter((t) => t.owner_id === me || (t.group_id && mine.has(t.group_id))).sort((a, b) => b.start_date.localeCompare(a.start_date))
  }, [trips, groups, me])
}
