
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: '17.2'
  }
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
            "app_settings": {
                  Row: {
                    "key": string,"updated_at": string,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "key": string,"updated_at"?: string,"value": NonNullable<Json>
                  }
                  Update: {
                    "key"?: string,"updated_at"?: string,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"assignments": {
                  Row: {
                    "assigned_at": string,"assigned_by": string | null,"due_date": string | null,"id": string,"module_id": string,"path_id": string | null,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"due_date"?: string | null,"id"?: string,"module_id": string,"path_id"?: string | null,"profile_id": string
                  }
                  Update: {
                    "assigned_at"?: string,"assigned_by"?: string | null,"due_date"?: string | null,"id"?: string,"module_id"?: string,"path_id"?: string | null,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "assignments_assigned_by_fkey"
      columns: ["assigned_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_path_id_fkey"
      columns: ["path_id"]
isOneToOne: false
      referencedRelation: "paths"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor_id": string | null,"at": string,"detail": NonNullable<Json>,"entity": string,"entity_id": string | null,"id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor_id"?: string | null,"at"?: string,"detail"?: NonNullable<Json>,"entity": string,"entity_id"?: string | null,"id"?: string
                  }
                  Update: {
                    "action"?: string,"actor_id"?: string | null,"at"?: string,"detail"?: NonNullable<Json>,"entity"?: string,"entity_id"?: string | null,"id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "audit_log_actor_id_fkey"
      columns: ["actor_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"branches": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"competencies": {
                  Row: {
                    "achieved_at": string | null,"expires_at": string | null,"module_id": string,"module_version": number | null,"profile_id": string,"status": Database["public"]['Enums']["competency_status"],"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "achieved_at"?: string | null,"expires_at"?: string | null,"module_id": string,"module_version"?: number | null,"profile_id": string,"status"?: Database["public"]['Enums']["competency_status"],"updated_at"?: string
                  }
                  Update: {
                    "achieved_at"?: string | null,"expires_at"?: string | null,"module_id"?: string,"module_version"?: number | null,"profile_id"?: string,"status"?: Database["public"]['Enums']["competency_status"],"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "competencies_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "competencies_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"job_roles": {
                  Row: {
                    "active": boolean,"created_at": string,"description": string,"id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"description"?: string,"id"?: string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"description"?: string,"id"?: string,"name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"lesson_pictures": {
                  Row: {
                    "caption": string,"created_at": string,"id": string,"lesson_id": string,"position": number,"storage_path": string
                  }
                  ComputedFields: never
                  Insert: {
                    "caption"?: string,"created_at"?: string,"id"?: string,"lesson_id": string,"position"?: number,"storage_path": string
                  }
                  Update: {
                    "caption"?: string,"created_at"?: string,"id"?: string,"lesson_id"?: string,"position"?: number,"storage_path"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_pictures_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    }
                  ]
                },"lesson_progress": {
                  Row: {
                    "completed_at": string | null,"lesson_id": string,"module_version": number | null,"position_seconds": number,"profile_id": string,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "completed_at"?: string | null,"lesson_id": string,"module_version"?: number | null,"position_seconds"?: number,"profile_id": string,"started_at"?: string
                  }
                  Update: {
                    "completed_at"?: string | null,"lesson_id"?: string,"module_version"?: number | null,"position_seconds"?: number,"profile_id"?: string,"started_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "lesson_progress_lesson_id_fkey"
      columns: ["lesson_id"]
isOneToOne: false
      referencedRelation: "lessons"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "lesson_progress_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"lessons": {
                  Row: {
                    "body_html": string,"created_at": string,"duration_seconds": number | null,"id": string,"kind": Database["public"]['Enums']["lesson_kind"],"module_id": string,"mux_asset_id": string | null,"mux_playback_id": string | null,"mux_upload_id": string | null,"position": number,"title": string,"updated_at": string,"video_source": string | null,"video_status": string | null,"video_url": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "body_html"?: string,"created_at"?: string,"duration_seconds"?: number | null,"id"?: string,"kind": Database["public"]['Enums']["lesson_kind"],"module_id": string,"mux_asset_id"?: string | null,"mux_playback_id"?: string | null,"mux_upload_id"?: string | null,"position"?: number,"title": string,"updated_at"?: string,"video_source"?: string | null,"video_status"?: string | null,"video_url"?: string | null
                  }
                  Update: {
                    "body_html"?: string,"created_at"?: string,"duration_seconds"?: number | null,"id"?: string,"kind"?: Database["public"]['Enums']["lesson_kind"],"module_id"?: string,"mux_asset_id"?: string | null,"mux_playback_id"?: string | null,"mux_upload_id"?: string | null,"position"?: number,"title"?: string,"updated_at"?: string,"video_source"?: string | null,"video_status"?: string | null,"video_url"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "lessons_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"licences": {
                  Row: {
                    "created_at": string,"expires_on": string | null,"file_path": string | null,"id": string,"issued_on": string | null,"kind": string,"notes": string,"profile_id": string,"reference": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"expires_on"?: string | null,"file_path"?: string | null,"id"?: string,"issued_on"?: string | null,"kind": string,"notes"?: string,"profile_id": string,"reference"?: string
                  }
                  Update: {
                    "created_at"?: string,"expires_on"?: string | null,"file_path"?: string | null,"id"?: string,"issued_on"?: string | null,"kind"?: string,"notes"?: string,"profile_id"?: string,"reference"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "licences_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"module_related": {
                  Row: {
                    "module_id": string,"position": number,"related_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "module_id": string,"position"?: number,"related_id": string
                  }
                  Update: {
                    "module_id"?: string,"position"?: number,"related_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "module_related_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "module_related_related_id_fkey"
      columns: ["related_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"module_versions": {
                  Row: {
                    "change_kind": Database["public"]['Enums']["change_kind"],"id": string,"module_id": string,"notes": string,"published_at": string,"published_by": string | null,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "change_kind"?: Database["public"]['Enums']["change_kind"],"id"?: string,"module_id": string,"notes"?: string,"published_at"?: string,"published_by"?: string | null,"version": number
                  }
                  Update: {
                    "change_kind"?: Database["public"]['Enums']["change_kind"],"id"?: string,"module_id"?: string,"notes"?: string,"published_at"?: string,"published_by"?: string | null,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "module_versions_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "module_versions_published_by_fkey"
      columns: ["published_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"modules": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"owner_id": string | null,"pass_mark": number,"published_at": string | null,"quiz_question_count": number | null,"refresh_months": number | null,"required_before_unsupervised": boolean,"requires_signoff": boolean,"review_date": string | null,"signoff_by": string,"status": Database["public"]['Enums']["module_status"],"summary": string,"title": string,"updated_at": string,"version": number
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"owner_id"?: string | null,"pass_mark"?: number,"published_at"?: string | null,"quiz_question_count"?: number | null,"refresh_months"?: number | null,"required_before_unsupervised"?: boolean,"requires_signoff"?: boolean,"review_date"?: string | null,"signoff_by"?: string,"status"?: Database["public"]['Enums']["module_status"],"summary"?: string,"title": string,"updated_at"?: string,"version"?: number
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"owner_id"?: string | null,"pass_mark"?: number,"published_at"?: string | null,"quiz_question_count"?: number | null,"refresh_months"?: number | null,"required_before_unsupervised"?: boolean,"requires_signoff"?: boolean,"review_date"?: string | null,"signoff_by"?: string,"status"?: Database["public"]['Enums']["module_status"],"summary"?: string,"title"?: string,"updated_at"?: string,"version"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "modules_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "modules_owner_id_fkey"
      columns: ["owner_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"path_modules": {
                  Row: {
                    "due_days": number | null,"module_id": string,"path_id": string,"position": number
                  }
                  ComputedFields: never
                  Insert: {
                    "due_days"?: number | null,"module_id": string,"path_id": string,"position"?: number
                  }
                  Update: {
                    "due_days"?: number | null,"module_id"?: string,"path_id"?: string,"position"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "path_modules_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "path_modules_path_id_fkey"
      columns: ["path_id"]
isOneToOne: false
      referencedRelation: "paths"
      referencedColumns: ["id"]
    }
                  ]
                },"paths": {
                  Row: {
                    "active": boolean,"created_at": string,"id": string,"job_role_id": string,"name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"job_role_id": string,"name": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"id"?: string,"job_role_id"?: string,"name"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "paths_job_role_id_fkey"
      columns: ["job_role_id"]
isOneToOne: true
      referencedRelation: "job_roles"
      referencedColumns: ["id"]
    }
                  ]
                },"profile_job_roles": {
                  Row: {
                    "job_role_id": string,"profile_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "job_role_id": string,"profile_id": string
                  }
                  Update: {
                    "job_role_id"?: string,"profile_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profile_job_roles_job_role_id_fkey"
      columns: ["job_role_id"]
isOneToOne: false
      referencedRelation: "job_roles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profile_job_roles_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "active": boolean,"branch_id": string | null,"created_at": string,"email": string,"full_name": string,"id": string,"manager_id": string | null,"roles": (Database["public"]['Enums']["app_role"])[],"start_date": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"branch_id"?: string | null,"created_at"?: string,"email": string,"full_name"?: string,"id": string,"manager_id"?: string | null,"roles"?: (Database["public"]['Enums']["app_role"])[],"start_date"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "active"?: boolean,"branch_id"?: string | null,"created_at"?: string,"email"?: string,"full_name"?: string,"id"?: string,"manager_id"?: string | null,"roles"?: (Database["public"]['Enums']["app_role"])[],"start_date"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "profiles_branch_id_fkey"
      columns: ["branch_id"]
isOneToOne: false
      referencedRelation: "branches"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "profiles_manager_id_fkey"
      columns: ["manager_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"question_options": {
                  Row: {
                    "id": string,"is_correct": boolean,"label": string,"position": number,"question_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"is_correct"?: boolean,"label": string,"position"?: number,"question_id": string
                  }
                  Update: {
                    "id"?: string,"is_correct"?: boolean,"label"?: string,"position"?: number,"question_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "question_options_question_id_fkey"
      columns: ["question_id"]
isOneToOne: false
      referencedRelation: "questions"
      referencedColumns: ["id"]
    }
                  ]
                },"questions": {
                  Row: {
                    "active": boolean,"created_at": string,"explanation": string,"id": string,"kind": string,"module_id": string,"position": number,"prompt": string
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"created_at"?: string,"explanation"?: string,"id"?: string,"kind"?: string,"module_id": string,"position"?: number,"prompt": string
                  }
                  Update: {
                    "active"?: boolean,"created_at"?: string,"explanation"?: string,"id"?: string,"kind"?: string,"module_id"?: string,"position"?: number,"prompt"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "questions_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    }
                  ]
                },"quiz_attempts": {
                  Row: {
                    "answers": NonNullable<Json>,"created_at": string,"id": string,"module_id": string,"module_version": number,"passed": boolean,"profile_id": string,"score": number
                  }
                  ComputedFields: never
                  Insert: {
                    "answers"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"module_id": string,"module_version": number,"passed": boolean,"profile_id": string,"score": number
                  }
                  Update: {
                    "answers"?: NonNullable<Json>,"created_at"?: string,"id"?: string,"module_id"?: string,"module_version"?: number,"passed"?: boolean,"profile_id"?: string,"score"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "quiz_attempts_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "quiz_attempts_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"reminder_log": {
                  Row: {
                    "id": string,"kind": string,"profile_id": string | null,"sent_at": string,"subject": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id"?: string,"kind": string,"profile_id"?: string | null,"sent_at"?: string,"subject"?: string
                  }
                  Update: {
                    "id"?: string,"kind"?: string,"profile_id"?: string | null,"sent_at"?: string,"subject"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "reminder_log_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                },"signoffs": {
                  Row: {
                    "evidence_paths": (string)[],"id": string,"module_id": string,"module_version": number,"notes": string,"profile_id": string,"signed_at": string,"signed_by": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "evidence_paths"?: (string)[],"id"?: string,"module_id": string,"module_version": number,"notes"?: string,"profile_id": string,"signed_at"?: string,"signed_by"?: string | null
                  }
                  Update: {
                    "evidence_paths"?: (string)[],"id"?: string,"module_id"?: string,"module_version"?: number,"notes"?: string,"profile_id"?: string,"signed_at"?: string,"signed_by"?: string | null
                  }
                  Relationships: [
                    {
      foreignKeyName: "signoffs_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "signoffs_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "signoffs_signed_by_fkey"
      columns: ["signed_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Views: {
            "assignment_status": {
                  Row: {
                    "achieved_at": string | null,"assigned_at": string,"competency_status": Database["public"]['Enums']["competency_status"] | null,"due_date": string | null,"expires_at": string | null,"id": string,"lessons_done": number,"lessons_total": number,"module_id": string,"module_title": string,"profile_id": string,"required_before_unsupervised": boolean,"requires_signoff": boolean,"state": string | null
                  }
                  ComputedFields: never
                  Relationships: [
                    {
      foreignKeyName: "assignments_module_id_fkey"
      columns: ["module_id"]
isOneToOne: false
      referencedRelation: "modules"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "assignments_profile_id_fkey"
      columns: ["profile_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    }
                  ]
                }
          }
          Functions: {
            "assign_path_modules":
{ Args: { "p_module"?: string,"p_path"?: string,"p_profile"?: string }; Returns: number
                           },
"can_manage_person":
{ Args: { "person": string }; Returns: boolean
                           },
"can_see_person":
{ Args: { "person": string }; Returns: boolean
                           },
"can_sign_off":
{ Args: { "module": string,"person": string }; Returns: boolean
                           },
"current_roles":
{ Args: Record<PropertyKey, never>; Returns: (Database["public"]['Enums']["app_role"])[]
                           },
"has_role":
{ Args: { "wanted": Database["public"]['Enums']["app_role"] }; Returns: boolean
                           },
"is_active_user":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"is_author":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"manages":
{ Args: { "person": string }; Returns: boolean
                           },
"signoffs_recent":
{ Args: { "max_rows"?: number }; Returns: {
              "id": string,"module_title": string,"notes": string,"person_name": string,"signed_at": string,"signed_by_name": string
            }[]
                           },
"signoffs_waiting":
{ Args: Record<PropertyKey, never>; Returns: {
              "module_id": string,"module_title": string,"passed_at": string,"person_name": string,"profile_id": string
            }[]
                           },
"sync_assignments":
{ Args: Record<PropertyKey, never>; Returns: number
                           }
          }
          Enums: {
            "app_role": "admin"|"executive"|"manager"|"trainer"|"author","change_kind": "minor"|"major","competency_status": "in_progress"|"quiz_passed"|"competent"|"expired","lesson_kind": "video"|"pictures"|"sop","module_status": "draft"|"published"|"retired"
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
            "app_role": ["admin", "executive", "manager", "trainer", "author"],"change_kind": ["minor", "major"],"competency_status": ["in_progress", "quiz_passed", "competent", "expired"],"lesson_kind": ["video", "pictures", "sop"],"module_status": ["draft", "published", "retired"]
          }
        }
} as const
