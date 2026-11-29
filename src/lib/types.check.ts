/**
 * Compile-time guard: the hand-written row types in ./types.ts must match the columns of the
 * real database (./database.types.ts, generated with `npm run db:types`). If a migration adds,
 * removes or renames a column, `npm run typecheck` fails here until types.ts is updated.
 * This file has no runtime code.
 */
import type { Database } from './database.types'
import type {
  Goal,
  GoalMilestone,
  GoalTarget,
  Profile,
  Project,
  Task,
  TaskOccurrence,
  TaskSchedule,
} from './types'

type Row<T extends keyof Database['public']['Tables']> = Database['public']['Tables'][T]['Row']

type Equals<A, B> = [A] extends [B] ? ([B] extends [A] ? true : false) : false
type Assert<T extends true> = T

/** Same column names, and every hand-written field fits the database column type. */
type Matches<Hand, Db> =
  Equals<keyof Hand, keyof Db> extends true ? (Hand extends Db ? true : false) : false

// GoalMilestone omits updated_at on purpose (not used by the UI) — compare against the rest.
export type Checks = [
  Assert<Matches<Profile, Row<'profiles'>>>,
  Assert<Matches<Goal, Row<'goals'>>>,
  Assert<Matches<GoalMilestone, Omit<Row<'goal_milestones'>, 'updated_at'>>>,
  Assert<Matches<GoalTarget, Omit<Row<'goal_targets'>, 'created_at' | 'updated_at'>>>,
  Assert<Matches<Project, Row<'projects'>>>,
  Assert<Matches<Task, Row<'tasks'>>>,
  Assert<
    Matches<
      TaskSchedule,
      Omit<Row<'task_schedules'>, 'created_at' | 'updated_at' | 'last_generated_on'>
    >
  >,
  Assert<Matches<TaskOccurrence, Omit<Row<'task_occurrences'>, 'created_at' | 'updated_at'>>>,
]
