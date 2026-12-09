import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { BACKEND } from '@/data/backend'
import { supabase } from '@/data/supabase/client'
import { toDataError } from '@/data/supabase/repository'

/** Group invites by e-mail (cloud only, ADR-14). Membership itself is created by the database on acceptance. */
export interface SentInvite {
  id: string
  group_id: string
  email: string
  created_at: string
}
export interface ReceivedInvite {
  id: string
  group_id: string
  group_name: string
  invited_by_name: string
  created_at: string
}

const cloud = BACKEND === 'supabase'

export function useSentInvites(groupId: string | undefined, enabled: boolean) {
  return useQuery({
    queryKey: ['groupInvites', groupId],
    enabled: cloud && enabled && !!groupId,
    queryFn: async () => {
      const { data, error } = await supabase().from('group_invites').select('id, group_id, email, created_at').eq('group_id', groupId!).order('created_at')
      if (error) throw toDataError(error)
      return data as SentInvite[]
    },
  })
}

export function useReceivedInvites() {
  return useQuery({
    queryKey: ['myInvites'],
    enabled: cloud,
    queryFn: async () => {
      const { data, error } = await supabase().rpc('my_group_invites')
      if (error) throw toDataError(error)
      return (data ?? []) as ReceivedInvite[]
    },
  })
}

export function useInviteActions() {
  const client = useQueryClient()
  const refresh = () =>
    Promise.all(['groupInvites', 'myInvites', 'groups', 'groupMembers', 'profiles'].map((k) => client.invalidateQueries({ queryKey: [k] })))
  return {
    invite: useMutation({
      mutationFn: async ({ groupId, email }: { groupId: string; email: string }) => {
        const { error } = await supabase().from('group_invites').insert({ group_id: groupId, email: email.trim().toLowerCase() })
        if (error) throw toDataError(error)
      },
      onSuccess: refresh,
    }),
    cancel: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase().from('group_invites').delete().eq('id', id)
        if (error) throw toDataError(error)
      },
      onSuccess: refresh,
    }),
    accept: useMutation({
      mutationFn: async (id: string) => {
        const { error } = await supabase().rpc('accept_group_invite', { invite_id: id })
        if (error) throw toDataError(error)
      },
      // Everything the group shares (accounts, transactions, categories) becomes readable now.
      onSuccess: () => client.invalidateQueries(),
    }),
  }
}
