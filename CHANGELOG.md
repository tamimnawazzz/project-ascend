# Changelog

All notable changes to Project Ascend. Format based on Keep a Changelog.

## [Unreleased]

### Added

- 2026-11-30 — Phase 1 (verified locally: 77 pgTAP, 60 unit, 20 E2E tests passing): migrations for profiles, goals, milestones, targets, projects, tasks, recurring schedules/occurrences, XP ledger and account functions, with RLS and ownership triggers; pgTAP test suite; sign-up/sign-in/password-reset screens; goals, projects, tasks, subtasks, recurrence, Today and Week planning; profile, data export and account deletion in Settings.
- 2026-11-29 — Phase 0 foundation: Vite + React 19 + TypeScript 6 app shell; Tailwind v4 design tokens (light/dark); shadcn/ui; theme switcher with no-flash load; responsive navigation (desktop sidebar, mobile bottom bar + More sheet); code-split placeholder pages for unbuilt sections; error screen and 404; TanStack Query with error toasts; Supabase client with env validation that refuses secret keys; ESLint, Prettier, Vitest (21 tests), Playwright (desktop, Android, iOS projects); Supabase CLI config.
- 2026-11-29 — Planning documents: PRD, ARCHITECTURE, DATABASE_SCHEMA, IMPLEMENTATION_PLAN, TESTING, README, MASTER_PROMPT. No application code yet.
