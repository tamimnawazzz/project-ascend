
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "graphql_public": {
          Tables: {
            [_ in never]: never
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "graphql":
{ Args: { "extensions"?: Json,"operationName"?: string,"query"?: string,"variables"?: Json }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        },"public": {
          Tables: {
            "achievements": {
                  Row: {
                    "code": string,"description": string,"icon": string,"metric": string,"sort_order": number,"threshold": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code": string,"description": string,"icon": string,"metric": string,"sort_order"?: number,"threshold": number,"title": string
                  }
                  Update: {
                    "code"?: string,"description"?: string,"icon"?: string,"metric"?: string,"sort_order"?: number,"threshold"?: number,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"calendar_events": {
                  Row: {
                    "all_day": boolean,"created_at": string,"description": string | null,"end_date": string | null,"ends_at": string | null,"external_etag": string | null,"external_id": string | null,"external_source": string | null,"id": string,"location": string | null,"start_date": string | null,"starts_at": string | null,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "all_day"?: boolean,"created_at"?: string,"description"?: string | null,"end_date"?: string | null,"ends_at"?: string | null,"external_etag"?: string | null,"external_id"?: string | null,"external_source"?: string | null,"id"?: string,"location"?: string | null,"start_date"?: string | null,"starts_at"?: string | null,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "all_day"?: boolean,"created_at"?: string,"description"?: string | null,"end_date"?: string | null,"ends_at"?: string | null,"external_etag"?: string | null,"external_id"?: string | null,"external_source"?: string | null,"id"?: string,"location"?: string | null,"start_date"?: string | null,"starts_at"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"daily_challenges": {
                  Row: {
                    "active": boolean,"code": string,"description": string,"metric": string,"period": string,"sort_order": number,"target": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"code": string,"description": string,"metric": string,"period": string,"sort_order"?: number,"target": number,"title": string
                  }
                  Update: {
                    "active"?: boolean,"code"?: string,"description"?: string,"metric"?: string,"period"?: string,"sort_order"?: number,"target"?: number,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"focus_events": {
                  Row: {
                    "id": string,"occurred_at": string,"payload": NonNullable<Json>,"request_id": string,"session_id": string | null,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"occurred_at"?: string,"payload"?: NonNullable<Json>,"request_id": string,"session_id"?: string | null,"type": string,"user_id": string
                  }
                  Update: {
                    "id"?: string,"occurred_at"?: string,"payload"?: NonNullable<Json>,"request_id"?: string,"session_id"?: string | null,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "focus_events_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "focus_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"focus_preferences": {
                  Row: {
                    "abandoned_threshold_minutes": number,"created_at": string,"daily_target_minutes": number | null,"default_mode": string,"focus_minutes": number,"long_break_every": number,"long_break_minutes": number,"short_break_minutes": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "abandoned_threshold_minutes"?: number,"created_at"?: string,"daily_target_minutes"?: number | null,"default_mode"?: string,"focus_minutes"?: number,"long_break_every"?: number,"long_break_minutes"?: number,"short_break_minutes"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "abandoned_threshold_minutes"?: number,"created_at"?: string,"daily_target_minutes"?: number | null,"default_mode"?: string,"focus_minutes"?: number,"long_break_every"?: number,"long_break_minutes"?: number,"short_break_minutes"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"focus_segments": {
                  Row: {
                    "created_at": string,"end_reason": string | null,"ended_at": string | null,"id": string,"session_id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_reason"?: string | null,"ended_at"?: string | null,"id"?: string,"session_id": string,"started_at": string,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"end_reason"?: string | null,"ended_at"?: string | null,"id"?: string,"session_id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "focus_segments_session_id_fkey"
      columns: ["session_id"]
isOneToOne: false
      referencedRelation: "focus_sessions"
      referencedColumns: ["id"]
    }
                  ]
                },"focus_sessions": {
                  Row: {
                    "break_kind": string | null,"break_started_at": string | null,"config": NonNullable<Json>,"created_at": string,"ended_at": string | null,"goal_id": string | null,"id": string,"interval_focus_base": number,"interval_index": number,"mode": string,"note": string | null,"project_id": string | null,"started_at": string,"status": string,"task_id": string | null,"total_focus_seconds": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "break_kind"?: string | null,"break_started_at"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"ended_at"?: string | null,"goal_id"?: string | null,"id"?: string,"interval_focus_base"?: number,"interval_index"?: number,"mode": string,"note"?: string | null,"project_id"?: string | null,"started_at": string,"status": string,"task_id"?: string | null,"total_focus_seconds"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "break_kind"?: string | null,"break_started_at"?: string | null,"config"?: NonNullable<Json>,"created_at"?: string,"ended_at"?: string | null,"goal_id"?: string | null,"id"?: string,"interval_focus_base"?: number,"interval_index"?: number,"mode"?: string,"note"?: string | null,"project_id"?: string | null,"started_at"?: string,"status"?: string,"task_id"?: string | null,"total_focus_seconds"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "focus_sessions_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "focus_sessions_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "focus_sessions_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_milestones": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"due_date": string | null,"goal_id": string,"id": string,"sort_order": number,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"goal_id": string,"id"?: string,"sort_order"?: number,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"goal_id"?: string,"id"?: string,"sort_order"?: number,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_milestones_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"goal_targets": {
                  Row: {
                    "created_at": string,"goal_id": string,"id": string,"period": string,"target_minutes": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"goal_id": string,"id"?: string,"period": string,"target_minutes": number,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "created_at"?: string,"goal_id"?: string,"id"?: string,"period"?: string,"target_minutes"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "goal_targets_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"goals": {
                  Row: {
                    "category": string | null,"completed_at": string | null,"created_at": string,"deadline": string | null,"description": string | null,"id": string,"priority": string,"progress": number,"progress_mode": string,"start_date": string | null,"status": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"completed_at"?: string | null,"created_at"?: string,"deadline"?: string | null,"description"?: string | null,"id"?: string,"priority"?: string,"progress"?: number,"progress_mode"?: string,"start_date"?: string | null,"status"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category"?: string | null,"completed_at"?: string | null,"created_at"?: string,"deadline"?: string | null,"description"?: string | null,"id"?: string,"priority"?: string,"progress"?: number,"progress_mode"?: string,"start_date"?: string | null,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"habit_logs": {
                  Row: {
                    "completed_at": string,"habit_id": string,"id": string,"log_date": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string,"habit_id": string,"id"?: string,"log_date": string,"user_id": string
                  }
                  Update: {
                    "completed_at"?: string,"habit_id"?: string,"id"?: string,"log_date"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "habit_logs_habit_id_fkey"
      columns: ["habit_id"]
isOneToOne: false
      referencedRelation: "habits"
      referencedColumns: ["id"]
    }
                  ]
                },"habits": {
                  Row: {
                    "created_at": string,"description": string | null,"goal_id": string | null,"id": string,"reminder_time": string | null,"schedule": string,"sort_order": number,"status": string,"title": string,"updated_at": string,"user_id": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"description"?: string | null,"goal_id"?: string | null,"id"?: string,"reminder_time"?: string | null,"schedule"?: string,"sort_order"?: number,"status"?: string,"title": string,"updated_at"?: string,"user_id"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "created_at"?: string,"description"?: string | null,"goal_id"?: string | null,"id"?: string,"reminder_time"?: string | null,"schedule"?: string,"sort_order"?: number,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "habits_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"notification_preferences": {
                  Row: {
                    "created_at": string,"daily_planning": boolean,"daily_planning_time": string,"daily_review": boolean,"daily_review_time": string,"deadline_time": string,"goal_deadlines": boolean,"habit_reminders": boolean,"push_enabled": boolean,"quiet_end": string | null,"quiet_start": string | null,"task_deadlines": boolean,"updated_at": string,"user_id": string,"weekly_review": boolean,"weekly_review_day": number,"weekly_review_time": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"daily_planning"?: boolean,"daily_planning_time"?: string,"daily_review"?: boolean,"daily_review_time"?: string,"deadline_time"?: string,"goal_deadlines"?: boolean,"habit_reminders"?: boolean,"push_enabled"?: boolean,"quiet_end"?: string | null,"quiet_start"?: string | null,"task_deadlines"?: boolean,"updated_at"?: string,"user_id"?: string,"weekly_review"?: boolean,"weekly_review_day"?: number,"weekly_review_time"?: string
                  }
                  Update: {
                    "created_at"?: string,"daily_planning"?: boolean,"daily_planning_time"?: string,"daily_review"?: boolean,"daily_review_time"?: string,"deadline_time"?: string,"goal_deadlines"?: boolean,"habit_reminders"?: boolean,"push_enabled"?: boolean,"quiet_end"?: string | null,"quiet_start"?: string | null,"task_deadlines"?: boolean,"updated_at"?: string,"user_id"?: string,"weekly_review"?: boolean,"weekly_review_day"?: number,"weekly_review_time"?: string
                  }
                  Relationships: [
                    
                  ]
                },"notifications": {
                  Row: {
                    "body": string | null,"created_at": string,"id": string,"link": string | null,"read_at": string | null,"reminder_id": string | null,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"reminder_id"?: string | null,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "body"?: string | null,"created_at"?: string,"id"?: string,"link"?: string | null,"read_at"?: string | null,"reminder_id"?: string | null,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_reminder_id_fkey"
      columns: ["reminder_id"]
isOneToOne: true
      referencedRelation: "reminders"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "created_at": string,"display_name": string | null,"id": string,"onboarding_done": boolean,"timezone": string,"updated_at": string,"week_start": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"display_name"?: string | null,"id": string,"onboarding_done"?: boolean,"timezone"?: string,"updated_at"?: string,"week_start"?: number
                  }
                  Update: {
                    "created_at"?: string,"display_name"?: string | null,"id"?: string,"onboarding_done"?: boolean,"timezone"?: string,"updated_at"?: string,"week_start"?: number
                  }
                  Relationships: [
                    
                  ]
                },"progression_config": {
                  Row: {
                    "id": boolean,"level_base": number,"level_exponent": number,"streak_min_seconds": number
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: boolean,"level_base"?: number,"level_exponent"?: number,"streak_min_seconds"?: number
                  }
                  Update: {
                    "id"?: boolean,"level_base"?: number,"level_exponent"?: number,"streak_min_seconds"?: number
                  }
                  Relationships: [
                    
                  ]
                },"projects": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"deadline": string | null,"description": string | null,"goal_id": string | null,"id": string,"status": string,"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"deadline"?: string | null,"description"?: string | null,"goal_id"?: string | null,"id"?: string,"status"?: string,"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"deadline"?: string | null,"description"?: string | null,"goal_id"?: string | null,"id"?: string,"status"?: string,"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    }
                  ]
                },"push_subscriptions": {
                  Row: {
                    "auth": string,"created_at": string,"disabled_at": string | null,"endpoint": string,"failure_count": number,"id": string,"last_success_at": string | null,"p256dh": string,"user_agent": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "auth": string,"created_at"?: string,"disabled_at"?: string | null,"endpoint": string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh": string,"user_agent"?: string | null,"user_id": string
                  }
                  Update: {
                    "auth"?: string,"created_at"?: string,"disabled_at"?: string | null,"endpoint"?: string,"failure_count"?: number,"id"?: string,"last_success_at"?: string | null,"p256dh"?: string,"user_agent"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"rank_tiers": {
                  Row: {
                    "min_xp": number,"rank": string,"sort_order": number,"title": string
                  }
                  ComputedFields: never
                  Insert: {
                    "min_xp": number,"rank": string,"sort_order": number,"title": string
                  }
                  Update: {
                    "min_xp"?: number,"rank"?: string,"sort_order"?: number,"title"?: string
                  }
                  Relationships: [
                    
                  ]
                },"reminders": {
                  Row: {
                    "attempts": number,"body": string | null,"claimed_at": string | null,"created_at": string,"entity_id": string | null,"fire_at": string,"for_date": string,"id": string,"idempotency_key": string,"last_error": string | null,"link": string | null,"sent_at": string | null,"status": string,"title": string,"type": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"body"?: string | null,"claimed_at"?: string | null,"created_at"?: string,"entity_id"?: string | null,"fire_at": string,"for_date": string,"id"?: string,"idempotency_key": string,"last_error"?: string | null,"link"?: string | null,"sent_at"?: string | null,"status"?: string,"title": string,"type": string,"user_id": string
                  }
                  Update: {
                    "attempts"?: number,"body"?: string | null,"claimed_at"?: string | null,"created_at"?: string,"entity_id"?: string | null,"fire_at"?: string,"for_date"?: string,"id"?: string,"idempotency_key"?: string,"last_error"?: string | null,"link"?: string | null,"sent_at"?: string | null,"status"?: string,"title"?: string,"type"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"task_occurrences": {
                  Row: {
                    "completed_at": string | null,"created_at": string,"id": string,"occurrence_date": string,"schedule_id": string,"status": string,"task_id": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"occurrence_date": string,"schedule_id": string,"status"?: string,"task_id": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"created_at"?: string,"id"?: string,"occurrence_date"?: string,"schedule_id"?: string,"status"?: string,"task_id"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_occurrences_schedule_id_fkey"
      columns: ["schedule_id"]
isOneToOne: false
      referencedRelation: "task_schedules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "task_occurrences_task_id_fkey"
      columns: ["task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"task_schedules": {
                  Row: {
                    "created_at": string,"end_date": string | null,"id": string,"last_generated_on": string | null,"month_day": number | null,"rule": string,"start_date": string,"task_id": string,"updated_at": string,"user_id": string,"weekdays": (number)[]
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"end_date"?: string | null,"id"?: string,"last_generated_on"?: string | null,"month_day"?: number | null,"rule": string,"start_date": string,"task_id": string,"updated_at"?: string,"user_id"?: string,"weekdays"?: (number)[]
                  }
                  Update: {
                    "created_at"?: string,"end_date"?: string | null,"id"?: string,"last_generated_on"?: string | null,"month_day"?: number | null,"rule"?: string,"start_date"?: string,"task_id"?: string,"updated_at"?: string,"user_id"?: string,"weekdays"?: (number)[]
                  }
                  Relationships: [
                    {
      foreignKeyName: "task_schedules_task_id_fkey"
      columns: ["task_id"]
isOneToOne: true
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    }
                  ]
                },"tasks": {
                  Row: {
                    "category": string | null,"completed_at": string | null,"created_at": string,"due_date": string | null,"estimated_minutes": number | null,"goal_id": string | null,"id": string,"notes": string | null,"parent_task_id": string | null,"planned_date": string | null,"priority": string,"project_id": string | null,"sort_order": number,"start_date": string | null,"status": string,"tags": (string)[],"title": string,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "category"?: string | null,"completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"estimated_minutes"?: number | null,"goal_id"?: string | null,"id"?: string,"notes"?: string | null,"parent_task_id"?: string | null,"planned_date"?: string | null,"priority"?: string,"project_id"?: string | null,"sort_order"?: number,"start_date"?: string | null,"status"?: string,"tags"?: (string)[],"title": string,"updated_at"?: string,"user_id"?: string
                  }
                  Update: {
                    "category"?: string | null,"completed_at"?: string | null,"created_at"?: string,"due_date"?: string | null,"estimated_minutes"?: number | null,"goal_id"?: string | null,"id"?: string,"notes"?: string | null,"parent_task_id"?: string | null,"planned_date"?: string | null,"priority"?: string,"project_id"?: string | null,"sort_order"?: number,"start_date"?: string | null,"status"?: string,"tags"?: (string)[],"title"?: string,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "tasks_goal_id_fkey"
      columns: ["goal_id"]
isOneToOne: false
      referencedRelation: "goals"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_parent_task_id_fkey"
      columns: ["parent_task_id"]
isOneToOne: false
      referencedRelation: "tasks"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "tasks_project_id_fkey"
      columns: ["project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["id"]
    }
                  ]
                },"user_achievements": {
                  Row: {
                    "achievement_code": string,"id": string,"unlocked_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achievement_code": string,"id"?: string,"unlocked_at"?: string,"user_id": string
                  }
                  Update: {
                    "achievement_code"?: string,"id"?: string,"unlocked_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_achievements_achievement_code_fkey"
      columns: ["achievement_code"]
isOneToOne: false
      referencedRelation: "achievements"
      referencedColumns: ["code"]
    }
                  ]
                },"user_challenges": {
                  Row: {
                    "challenge_code": string,"completed_at": string | null,"id": string,"period_start": string,"progress": number,"target": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "challenge_code": string,"completed_at"?: string | null,"id"?: string,"period_start": string,"progress"?: number,"target": number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "challenge_code"?: string,"completed_at"?: string | null,"id"?: string,"period_start"?: string,"progress"?: number,"target"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "user_challenges_challenge_code_fkey"
      columns: ["challenge_code"]
isOneToOne: false
      referencedRelation: "daily_challenges"
      referencedColumns: ["code"]
    }
                  ]
                },"user_progression": {
                  Row: {
                    "lifetime_focus_seconds": number,"total_xp": number,"updated_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "lifetime_focus_seconds"?: number,"total_xp"?: number,"updated_at"?: string,"user_id": string
                  }
                  Update: {
                    "lifetime_focus_seconds"?: number,"total_xp"?: number,"updated_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"xp_rules": {
                  Row: {
                    "description": string,"event_type": string,"updated_at": string,"xp_amount": number
                  }
                  ComputedFields: never
                  Insert: {
                    "description": string,"event_type": string,"updated_at"?: string,"xp_amount": number
                  }
                  Update: {
                    "description"?: string,"event_type"?: string,"updated_at"?: string,"xp_amount"?: number
                  }
                  Relationships: [
                    
                  ]
                },"xp_transactions": {
                  Row: {
                    "amount": number,"created_at": string,"event_key": string,"event_type": string,"id": string,"source_id": string | null,"source_table": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount": number,"created_at"?: string,"event_key": string,"event_type": string,"id"?: string,"source_id"?: string | null,"source_table"?: string | null,"user_id": string
                  }
                  Update: {
                    "amount"?: number,"created_at"?: string,"event_key"?: string,"event_type"?: string,"id"?: string,"source_id"?: string | null,"source_table"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "xp_transactions_event_type_fkey"
      columns: ["event_type"]
isOneToOne: false
      referencedRelation: "xp_rules"
      referencedColumns: ["event_type"]
    }
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "analytics_breakdown":
{ Args: { "p_assignment"?: string,"p_from": string,"p_goal_id"?: string,"p_group": string,"p_project_id"?: string,"p_task_id"?: string,"p_to": string }; Returns: {
              "focus_seconds": number,"id": string,"sessions": number
            }[]
                           },
"analytics_records":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"analytics_series":
{ Args: { "p_assignment"?: string,"p_bucket"?: string,"p_from": string,"p_goal_id"?: string,"p_project_id"?: string,"p_task_id"?: string,"p_to": string }; Returns: {
              "bucket_start": string,"focus_seconds": number,"sessions": number
            }[]
                           },
"analytics_summary":
{ Args: { "p_assignment"?: string,"p_from": string,"p_goal_id"?: string,"p_project_id"?: string,"p_task_id"?: string,"p_to": string }; Returns: Json
                           },
"complete_habit":
{ Args: { "p_date"?: string,"p_habit_id": string }; Returns: Json
                           },
"complete_milestone":
{ Args: { "p_milestone_id": string }; Returns: Json
                           },
"complete_task":
{ Args: { "p_occurrence_id"?: string,"p_task_id": string }; Returns: Json
                           },
"delete_my_account":
{ Args: { "p_confirmation": string }; Returns: undefined
                           },
"delete_push_subscription":
{ Args: { "p_endpoint": string }; Returns: undefined
                           },
"export_my_data":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"focus_daily_totals":
{ Args: { "p_from": string,"p_to": string }; Returns: {
              "day": string,"focus_seconds": number
            }[]
                           },
"focus_delete_session":
{ Args: { "p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_discard":
{ Args: { "p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_finish":
{ Args: { "p_confirm_long"?: boolean,"p_corrected_end"?: string,"p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_get_active":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"focus_next_interval":
{ Args: { "p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_pause":
{ Args: { "p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_resume":
{ Args: { "p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_set_context":
{ Args: { "p_goal_id"?: string,"p_project_id"?: string,"p_request_id": string,"p_session_id": string,"p_task_id"?: string }; Returns: Json
                           },
"focus_start":
{ Args: { "p_goal_id"?: string,"p_mode": string,"p_project_id"?: string,"p_request_id": string,"p_task_id"?: string }; Returns: Json
                           },
"focus_start_break":
{ Args: { "p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"focus_trim_session":
{ Args: { "p_focus_seconds": number,"p_request_id": string,"p_session_id": string }; Returns: Json
                           },
"generate_occurrences":
{ Args: { "p_until"?: string }; Returns: number
                           },
"level_for_xp":
{ Args: { "p_xp": number }; Returns: {
              "level": number,"level_start_xp": number,"next_level_xp": number
            }[]
                           },
"mark_notifications_read":
{ Args: { "p_ids"?: (string)[] }; Returns: number
                           },
"rank_for_xp":
{ Args: { "p_xp": number }; Returns: string
                           },
"reopen_milestone":
{ Args: { "p_milestone_id": string }; Returns: undefined
                           },
"reopen_task":
{ Args: { "p_occurrence_id"?: string,"p_task_id": string }; Returns: undefined
                           },
"save_push_subscription":
{ Args: { "p_auth": string,"p_endpoint": string,"p_p256dh": string,"p_user_agent"?: string }; Returns: string
                           },
"send_test_notification":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"skip_occurrence":
{ Args: { "p_occurrence_id": string }; Returns: undefined
                           },
"status_overview":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"sync_notifications":
{ Args: Record<PropertyKey, never>; Returns: Json
                           },
"uncomplete_habit":
{ Args: { "p_date"?: string,"p_habit_id": string }; Returns: undefined
                           },
"user_today":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"worker_report":
{ Args: { "p_results": Json }; Returns: Json
                           },
"worker_tick":
{ Args: { "p_limit"?: number }; Returns: Json
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Insert: infer I
    }
    ? I
    : never
  : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
  ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
      Update: infer U
    }
    ? U
    : never
  : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "graphql_public": {
          Enums: {
            
          }
        },"public": {
          Enums: {
            
          }
        }
} as const
