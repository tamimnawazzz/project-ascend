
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
            "focus_events": {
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
"complete_milestone":
{ Args: { "p_milestone_id": string }; Returns: Json
                           },
"complete_task":
{ Args: { "p_occurrence_id"?: string,"p_task_id": string }; Returns: Json
                           },
"delete_my_account":
{ Args: { "p_confirmation": string }; Returns: undefined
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
"reopen_milestone":
{ Args: { "p_milestone_id": string }; Returns: undefined
                           },
"reopen_task":
{ Args: { "p_occurrence_id"?: string,"p_task_id": string }; Returns: undefined
                           },
"skip_occurrence":
{ Args: { "p_occurrence_id": string }; Returns: undefined
                           },
"user_today":
{ Args: Record<PropertyKey, never>; Returns: string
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
