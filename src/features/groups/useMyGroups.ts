import { useMemo } from 'react'
import { useAllProfilesCollection, useCollection } from '@/data/hooks'
import { useSession } from '@/data/session'

/** Groups the active profile belongs to (as owner or member), with members resolved to profiles. */
export function useMyGroups() {
  const me = useSession((s) => s.activeProfileId)
  const { data: groups = [] } = useAllProfilesCollection('groups')
  const { data: members = [] } = useCollection('groupMembers')
  const { data: profiles = [] } = useCollection('profiles')
  return useMemo(() => {
    const mine = new Set(members.filter((m) => m.profile_id === me).map((m) => m.group_id))
    return groups
      .filter((g) => mine.has(g.id) || g.owner_id === me)
      .map((g) => ({
        ...g,
        members: members
          .filter((m) => m.group_id === g.id)
          .map((m) => ({ ...m, profile: profiles.find((p) => p.id === m.profile_id) }))
          .filter((m) => m.profile),
      }))
  }, [groups, members, profiles, me])
}

export type MyGroup = ReturnType<typeof useMyGroups>[number]
