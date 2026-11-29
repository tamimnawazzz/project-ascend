import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { getSupabase } from '@/lib/supabase'
import { unwrap } from '@/lib/errors'
import type { Project } from '@/lib/types'

export const projectKeys = { all: ['projects'] as const }

export function useProjects() {
  return useQuery({
    queryKey: projectKeys.all,
    queryFn: async () =>
      unwrap(
        await getSupabase()
          .from('projects')
          .select('*')
          .order('created_at', { ascending: false })
          .returns<Project[]>(),
      ),
  })
}

export function useProject(id: string | undefined) {
  const query = useProjects()
  return { ...query, data: query.data?.find((p) => p.id === id) }
}

export type ProjectInput = Pick<
  Project,
  'title' | 'description' | 'status' | 'deadline' | 'goal_id'
>

export function useSaveProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, input }: { id?: string; input: Partial<ProjectInput> }) => {
      const table = getSupabase().from('projects')
      return unwrap(
        id
          ? await table.update(input).eq('id', id).select('*').single<Project>()
          : await table.insert(input).select('*').single<Project>(),
      )
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: projectKeys.all })
      // A goal change on a project propagates to its tasks in the database.
      void qc.invalidateQueries({ queryKey: ['tasks'] })
    },
  })
}

export function useDeleteProject() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await getSupabase().from('projects').delete().eq('id', id)),
    onSuccess: () => {
      toast.success('Project deleted. Its tasks moved to the inbox.')
      void qc.invalidateQueries({ queryKey: projectKeys.all })
      void qc.invalidateQueries({ queryKey: ['tasks'] })
    },
  })
}
