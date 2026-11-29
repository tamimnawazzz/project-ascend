import type { Goal, Project, Task } from '@/lib/types'

export interface FocusContext {
  taskId: string | null
  projectId: string | null
  goalId: string | null
}

export const NO_CONTEXT: FocusContext = { taskId: null, projectId: null, goalId: null }

/** Short label for a context: "Task · Project" etc. */
export function describeContext(
  ctx: FocusContext,
  tasks: Task[],
  projects: Project[],
  goals: Goal[],
): { title: string; subtitle: string | null } {
  if (ctx.taskId) {
    const t = tasks.find((x) => x.id === ctx.taskId)
    const p = projects.find((x) => x.id === t?.project_id)
    const g = goals.find((x) => x.id === (p?.goal_id ?? t?.goal_id))
    return {
      title: t?.title ?? 'Task',
      subtitle: [p?.title, g?.title].filter(Boolean).join(' · ') || null,
    }
  }
  if (ctx.projectId) {
    const p = projects.find((x) => x.id === ctx.projectId)
    const g = goals.find((x) => x.id === p?.goal_id)
    return { title: p?.title ?? 'Project', subtitle: g?.title ?? null }
  }
  if (ctx.goalId) {
    return { title: goals.find((x) => x.id === ctx.goalId)?.title ?? 'Goal', subtitle: null }
  }
  return { title: 'No task selected', subtitle: 'Unassigned focus' }
}
