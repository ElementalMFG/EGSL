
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
            "admin_apps": {
                  Row: {
                    "added_at": string,"factor_id": string,"name": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "added_at"?: string,"factor_id": string,"name": string,"user_id": string
                  }
                  Update: {
                    "added_at"?: string,"factor_id"?: string,"name"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_apps_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "admin_users"
      referencedColumns: ["user_id"]
    }
                  ]
                },"admin_sessions": {
                  Row: {
                    "factor_id": string,"fresh_code_at": string | null,"last_used_at": string,"session_id": string,"started_at": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "factor_id": string,"fresh_code_at"?: string | null,"last_used_at"?: string,"session_id": string,"started_at"?: string,"user_id": string
                  }
                  Update: {
                    "factor_id"?: string,"fresh_code_at"?: string | null,"last_used_at"?: string,"session_id"?: string,"started_at"?: string,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_sessions_factor_id_fkey"
      columns: ["factor_id"]
isOneToOne: false
      referencedRelation: "admin_apps"
      referencedColumns: ["factor_id"]
    },{
      foreignKeyName: "admin_sessions_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "admin_users"
      referencedColumns: ["user_id"]
    }
                  ]
                },"admin_setup": {
                  Row: {
                    "accepted_at": string | null,"accepted_session_id": string | null,"code_hash": string,"expires_at": string,"tries": number,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"accepted_session_id"?: string | null,"code_hash": string,"expires_at": string,"tries"?: number,"user_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"accepted_session_id"?: string | null,"code_hash"?: string,"expires_at"?: string,"tries"?: number,"user_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_setup_user_id_fkey"
      columns: ["user_id"]
isOneToOne: true
      referencedRelation: "admin_users"
      referencedColumns: ["user_id"]
    }
                  ]
                },"admin_used_codes": {
                  Row: {
                    "code_hash": string,"factor_id": string,"used_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "code_hash": string,"factor_id": string,"used_at": string
                  }
                  Update: {
                    "code_hash"?: string,"factor_id"?: string,"used_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "admin_used_codes_factor_id_fkey"
      columns: ["factor_id"]
isOneToOne: false
      referencedRelation: "admin_apps"
      referencedColumns: ["factor_id"]
    }
                  ]
                },"admin_users": {
                  Row: {
                    "created_at": string,"created_by": string | null,"setup_done_at": string | null,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"setup_done_at"?: string | null,"user_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"setup_done_at"?: string | null,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"apple_accounts": {
                  Row: {
                    "apple_id": string,"created_at": string,"id": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "apple_id": string,"created_at"?: string,"id"?: string,"user_id": string
                  }
                  Update: {
                    "apple_id"?: string,"created_at"?: string,"id"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"audit_log": {
                  Row: {
                    "action": string,"actor": string | null,"at": string,"id": number,"new_row": Json | null,"old_row": Json | null,"record_id": string,"table_name": string
                  }
                  ComputedFields: never
                  Insert: {
                    "action": string,"actor"?: string | null,"at"?: string,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"record_id": string,"table_name": string
                  }
                  Update: {
                    "action"?: string,"actor"?: string | null,"at"?: string,"id"?: never,"new_row"?: Json | null,"old_row"?: Json | null,"record_id"?: string,"table_name"?: string
                  }
                  Relationships: [
                    
                  ]
                },"browser_marks": {
                  Row: {
                    "by_app_code": boolean,"last_used_at": string,"mark_hash": string,"user_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "by_app_code"?: boolean,"last_used_at"?: string,"mark_hash": string,"user_id": string
                  }
                  Update: {
                    "by_app_code"?: boolean,"last_used_at"?: string,"mark_hash"?: string,"user_id"?: string
                  }
                  Relationships: [
                    
                  ]
                },"business_settings": {
                  Row: {
                    "description": string | null,"is_public": boolean,"key": string,"status": string,"updated_at": string,"updated_by": string | null,"value": NonNullable<Json>
                  }
                  ComputedFields: never
                  Insert: {
                    "description"?: string | null,"is_public"?: boolean,"key": string,"status": string,"updated_at"?: string,"updated_by"?: string | null,"value": NonNullable<Json>
                  }
                  Update: {
                    "description"?: string | null,"is_public"?: boolean,"key"?: string,"status"?: string,"updated_at"?: string,"updated_by"?: string | null,"value"?: NonNullable<Json>
                  }
                  Relationships: [
                    
                  ]
                },"customers": {
                  Row: {
                    "company": string | null,"created_at": string,"email": string | null,"id": string,"name": string | null,"news_consent_at": string | null,"password_set_at": string | null,"phone": string | null,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "company"?: string | null,"created_at"?: string,"email"?: string | null,"id": string,"name"?: string | null,"news_consent_at"?: string | null,"password_set_at"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Update: {
                    "company"?: string | null,"created_at"?: string,"email"?: string | null,"id"?: string,"name"?: string | null,"news_consent_at"?: string | null,"password_set_at"?: string | null,"phone"?: string | null,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"email_log": {
                  Row: {
                    "at": string,"id": number,"kind": string,"provider_id": string | null,"result": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "at"?: string,"id"?: never,"kind": string,"provider_id"?: string | null,"result": string,"user_id"?: string | null
                  }
                  Update: {
                    "at"?: string,"id"?: never,"kind"?: string,"provider_id"?: string | null,"result"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                },"equipment": {
                  Row: {
                    "booking_mode": string,"category_id": string,"created_at": string,"description": string | null,"id": string,"import_key": string,"name": string,"needs_photo": boolean,"pool_quantity": number | null,"price_cents": number | null,"price_period": string | null,"status": string,"tracking": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_mode": string,"category_id": string,"created_at"?: string,"description"?: string | null,"id"?: string,"import_key": string,"name": string,"needs_photo"?: boolean,"pool_quantity"?: number | null,"price_cents"?: number | null,"price_period"?: string | null,"status": string,"tracking": string,"updated_at"?: string
                  }
                  Update: {
                    "booking_mode"?: string,"category_id"?: string,"created_at"?: string,"description"?: string | null,"id"?: string,"import_key"?: string,"name"?: string,"needs_photo"?: boolean,"pool_quantity"?: number | null,"price_cents"?: number | null,"price_period"?: string | null,"status"?: string,"tracking"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_category_id_fkey"
      columns: ["category_id"]
isOneToOne: false
      referencedRelation: "equipment_categories"
      referencedColumns: ["id"]
    }
                  ]
                },"equipment_categories": {
                  Row: {
                    "active": boolean,"id": string,"name": string,"slug": string,"sort_order": number
                  }
                  ComputedFields: never
                  Insert: {
                    "active"?: boolean,"id"?: string,"name": string,"slug": string,"sort_order"?: number
                  }
                  Update: {
                    "active"?: boolean,"id"?: string,"name"?: string,"slug"?: string,"sort_order"?: number
                  }
                  Relationships: [
                    
                  ]
                },"equipment_units": {
                  Row: {
                    "equipment_id": string,"id": string,"label": string,"notes": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "equipment_id": string,"id"?: string,"label": string,"notes"?: string | null,"status": string
                  }
                  Update: {
                    "equipment_id"?: string,"id"?: string,"label"?: string,"notes"?: string | null,"status"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "equipment_units_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    }
                  ]
                },"jobs": {
                  Row: {
                    "address_removed": boolean,"created_at": string,"done_at": string | null,"id": number,"key": string,"kind": string,"last_error": string | null,"locked_until": string | null,"next_try_at": string,"payload": NonNullable<Json>,"state": string,"tries": number
                  }
                  ComputedFields: never
                  Insert: {
                    "address_removed"?: boolean,"created_at"?: string,"done_at"?: string | null,"id"?: never,"key": string,"kind": string,"last_error"?: string | null,"locked_until"?: string | null,"next_try_at"?: string,"payload": NonNullable<Json>,"state"?: string,"tries"?: number
                  }
                  Update: {
                    "address_removed"?: boolean,"created_at"?: string,"done_at"?: string | null,"id"?: never,"key"?: string,"kind"?: string,"last_error"?: string | null,"locked_until"?: string | null,"next_try_at"?: string,"payload"?: NonNullable<Json>,"state"?: string,"tries"?: number
                  }
                  Relationships: [
                    
                  ]
                },"kit_items": {
                  Row: {
                    "equipment_id": string,"kit_id": string,"quantity": number
                  }
                  ComputedFields: never
                  Insert: {
                    "equipment_id": string,"kit_id": string,"quantity": number
                  }
                  Update: {
                    "equipment_id"?: string,"kit_id"?: string,"quantity"?: number
                  }
                  Relationships: [
                    {
      foreignKeyName: "kit_items_equipment_id_fkey"
      columns: ["equipment_id"]
isOneToOne: false
      referencedRelation: "equipment"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "kit_items_kit_id_fkey"
      columns: ["kit_id"]
isOneToOne: false
      referencedRelation: "kits"
      referencedColumns: ["id"]
    }
                  ]
                },"kits": {
                  Row: {
                    "booking_mode": string,"description": string | null,"id": string,"import_key": string,"name": string,"price_cents": number | null,"price_period": string | null,"status": string
                  }
                  ComputedFields: never
                  Insert: {
                    "booking_mode": string,"description"?: string | null,"id"?: string,"import_key": string,"name": string,"price_cents"?: number | null,"price_period"?: string | null,"status": string
                  }
                  Update: {
                    "booking_mode"?: string,"description"?: string | null,"id"?: string,"import_key"?: string,"name"?: string,"price_cents"?: number | null,"price_period"?: string | null,"status"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sign_in_events": {
                  Row: {
                    "address_hash": string | null,"at": string,"by_app_code": boolean,"device": string | null,"email_kind": string | null,"id": number,"ip": unknown,"kind": string,"mark_hash": string | null,"new_device": boolean,"result": string,"user_id": string | null
                  }
                  ComputedFields: never
                  Insert: {
                    "address_hash"?: string | null,"at"?: string,"by_app_code"?: boolean,"device"?: string | null,"email_kind"?: string | null,"id"?: never,"ip": unknown,"kind": string,"mark_hash"?: string | null,"new_device"?: boolean,"result": string,"user_id"?: string | null
                  }
                  Update: {
                    "address_hash"?: string | null,"at"?: string,"by_app_code"?: boolean,"device"?: string | null,"email_kind"?: string | null,"id"?: never,"ip"?: unknown,"kind"?: string,"mark_hash"?: string | null,"new_device"?: boolean,"result"?: string,"user_id"?: string | null
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_setup_code":
{ Args: { "p_code": string,"p_session": string,"p_user": string }; Returns: boolean
                           },
"add_admin_app":
{ Args: { "p_factor": string,"p_name": string,"p_session": string,"p_user": string }; Returns: undefined
                           },
"admin_session_is_open":
{ Args: { "p_session": string,"p_user": string }; Returns: boolean
                           },
"audit_actor":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"auth_sends_nothing":
{ Args: { "event": Json }; Returns: Json
                           },
"begin_admin_change":
{ Args: { "p_actor": string }; Returns: string
                           },
"business_day":
{ Args: { "p_at": string }; Returns: Record<string, unknown>
                           },
"business_timezone":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"change_customer_email":
{ Args: { "p_actor": string,"p_old_address": string,"p_user": string }; Returns: undefined
                           },
"claim_jobs":
{ Args: { "p_id"?: number,"p_limit": number }; Returns: {
              "address_removed": boolean,
"created_at": string,
"done_at": string | null,
"id": number,
"key": string,
"kind": string,
"last_error": string | null,
"locked_until": string | null,
"next_try_at": string,
"payload": NonNullable<Json>,
"state": string,
"tries": number
            }[]
                          SetofOptions: {
        from: "*"
        to: "jobs"
        isOneToOne: false
        isSetofReturn: true
      } },
"clean_up_sign_in":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"email_day":
{ Args: { "p_at": string }; Returns: Record<string, unknown>
                           },
"email_gate":
{ Args: { "p_address_hash": string,"p_ip": unknown,"p_kind": string,"p_strict": boolean }; Returns: string
                           },
"email_passes_gate":
{ Args: { "p_kind": string }; Returns: boolean
                           },
"email_requests_today":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"emails_sent_today":
{ Args: { "p_now": string }; Returns: number
                           },
"enqueue_job":
{ Args: { "p_at"?: string,"p_key": string,"p_kind": string,"p_payload": Json }; Returns: number
                           },
"finish_job":
{ Args: { "p_error": string,"p_id": number,"p_try": number }; Returns: string
                           },
"forget_browsers":
{ Args: { "p_user": string }; Returns: undefined
                           },
"grant_admin":
{ Args: { "p_actor"?: string,"user_email": string }; Returns: {
              "setup_code": string,"user_id": string
            }[]
                           },
"is_admin":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"job_pause":
{ Args: { "p_tries": number }; Returns: string
                           },
"launch_readiness":
{ Args: Record<PropertyKey, never>; Returns: {
              "item": string,"reason": string
            }[]
                           },
"lock_admins":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"lock_person":
{ Args: { "p_user": string }; Returns: undefined
                           },
"log_email":
{ Args: { "p_kind": string,"p_provider_id": string,"p_result": string,"p_user_id": string }; Returns: number
                           },
"my_access":
{ Args: Record<PropertyKey, never>; Returns: string
                           },
"open_apple_session":
{ Args: { "p_apple_id": string,"p_is_new": boolean,"p_name"?: string,"p_session": string,"p_user": string }; Returns: undefined
                           },
"public_settings":
{ Args: Record<PropertyKey, never>; Returns: {
              "key": string,"value": Json
            }[]
                           },
"record_fresh_code":
{ Args: { "p_factor": string,"p_session": string }; Returns: boolean
                           },
"register_admin_session":
{ Args: { "p_factor": string,"p_session": string,"p_user": string }; Returns: boolean
                           },
"remove_admin_app":
{ Args: { "p_factor": string,"p_session": string,"p_user": string }; Returns: undefined
                           },
"repair_customers":
{ Args: Record<PropertyKey, never>; Returns: number
                           },
"reset_admin_apps":
{ Args: { "p_actor"?: string,"p_user": string }; Returns: string
                           },
"retry_job":
{ Args: { "p_id": number }; Returns: undefined
                           },
"revoke_admin":
{ Args: { "p_actor"?: string,"p_user": string }; Returns: undefined
                           },
"session_is_live":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"session_password_at":
{ Args: { "p_session": string,"p_user": string }; Returns: string
                           },
"setup_code_hash":
{ Args: { "p_code": string,"p_user": string }; Returns: string
                           },
"setup_is_open":
{ Args: { "p_session": string,"p_user": string }; Returns: boolean
                           },
"sign_in_gate":
{ Args: { "p_address_hash": string,"p_ip": unknown,"p_kind": string,"p_mark_hash": string,"p_strict"?: boolean,"p_user_id": string }; Returns: {
              "decision": string,"event_id": number
            }[]
                           },
"sign_in_is_paused":
{ Args: { "p_event": Omit<Database["public"]['Tables']["sign_in_events"]['Row'], Database["public"]['Tables']["sign_in_events"]['ComputedFields']>,"p_now": string }; Returns: boolean
                           },
"sign_in_result":
{ Args: { "p_device": string,"p_event_id": number,"p_mark_hash": string,"p_result": string,"p_user_id": string }; Returns: boolean
                           },
"sign_in_setting":
{ Args: { "p_key": string }; Returns: number
                           },
"start_admin_setup":
{ Args: { "p_user": string }; Returns: string
                           },
"sync_customer":
{ Args: { "user_id": string }; Returns: undefined
                           },
"tell_about_pause":
{ Args: { "p_event": Omit<Database["public"]['Tables']["sign_in_events"]['Row'], Database["public"]['Tables']["sign_in_events"]['ComputedFields']>,"p_now": string }; Returns: undefined
                           },
"tell_admins":
{ Args: { "p_about": string,"p_by": string,"p_change"?: string,"p_kind": string }; Returns: undefined
                           },
"touch_admin_session":
{ Args: Record<PropertyKey, never>; Returns: boolean
                           },
"use_app_code":
{ Args: { "p_code_hash": string,"p_factor": string }; Returns: boolean
                           },
"use_fresh_code":
{ Args: { "p_session": string,"p_user": string }; Returns: undefined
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
