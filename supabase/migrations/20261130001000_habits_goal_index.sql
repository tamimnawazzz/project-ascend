-- Phase 6: hosted performance advisor.
-- habits.goal_id references goals with ON DELETE SET NULL; without an index, deleting any goal
-- scans every user's habits. (The other three unindexed foreign keys point at small
-- configuration catalogues that only change through migrations, so they are left as they are.)
create index if not exists habits_goal_idx on public.habits (goal_id) where goal_id is not null;
