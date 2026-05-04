export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "13.0.5"
  }
  public: {
    Tables: {
      farmer_feedback: {
        Row: {
          comment: string | null
          consumer_id: string
          created_at: string
          farmer_id: string
          id: string
          rating: number
        }
        Insert: {
          comment?: string | null
          consumer_id: string
          created_at?: string
          farmer_id: string
          id?: string
          rating: number
        }
        Update: {
          comment?: string | null
          consumer_id?: string
          created_at?: string
          farmer_id?: string
          id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "farmer_feedback_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
        ]
      }
      farmers: {
        Row: {
          aadhar_number: string
          address: string
          bank_account_number: string | null
          bank_holder_name: string | null
          bank_ifsc: string | null
          city: string | null
          contact_number: string
          created_at: string
          district: string | null
          email: string | null
          farmer_display_id: string
          full_name: string
          gst_number: string | null
          id: string
          is_verified: boolean | null
          latitude: number | null
          longitude: number | null
          state: string | null
          updated_at: string
          upi_id: string | null
          upi_qr_url: string | null
          user_id: string
          village: string | null
        }
        Insert: {
          aadhar_number: string
          address: string
          bank_account_number?: string | null
          bank_holder_name?: string | null
          bank_ifsc?: string | null
          city?: string | null
          contact_number: string
          created_at?: string
          district?: string | null
          email?: string | null
          farmer_display_id?: string
          full_name: string
          gst_number?: string | null
          id?: string
          is_verified?: boolean | null
          latitude?: number | null
          longitude?: number | null
          state?: string | null
          updated_at?: string
          upi_id?: string | null
          upi_qr_url?: string | null
          user_id: string
          village?: string | null
        }
        Update: {
          aadhar_number?: string
          address?: string
          bank_account_number?: string | null
          bank_holder_name?: string | null
          bank_ifsc?: string | null
          city?: string | null
          contact_number?: string
          created_at?: string
          district?: string | null
          email?: string | null
          farmer_display_id?: string
          full_name?: string
          gst_number?: string | null
          id?: string
          is_verified?: boolean | null
          latitude?: number | null
          longitude?: number | null
          state?: string | null
          updated_at?: string
          upi_id?: string | null
          upi_qr_url?: string | null
          user_id?: string
          village?: string | null
        }
        Relationships: []
      }
      enquiries: {
        Row: {
          id: string
          product_id: string
          farmer_id: string
          consumer_id: string | null
          guest_email: string | null
          message: string
          created_at: string
        }
        Insert: {
          id?: string
          product_id: string
          farmer_id: string
          consumer_id?: string | null
          guest_email?: string | null
          message: string
          created_at?: string
        }
        Update: {
          id?: string
          product_id?: string
          farmer_id?: string
          consumer_id?: string | null
          guest_email?: string | null
          message?: string
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "enquiries_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
          { foreignKeyName: "enquiries_farmer_id_fkey"; columns: ["farmer_id"]; isOneToOne: false; referencedRelation: "farmers"; referencedColumns: ["id"] },
        ]
      }
      cart_items: {
        Row: {
          id: string
          user_id: string
          product_id: string
          quantity: number
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          product_id: string
          quantity?: number
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          product_id?: string
          quantity?: number
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "cart_items_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ]
      }
      orders: {
        Row: {
          id: string
          consumer_id: string | null
          guest_email: string | null
          guest_name: string | null
          guest_phone: string | null
          access_token: string
          status: string
          delivery_address: string
          delivery_city: string
          delivery_state: string
          delivery_pincode: string
          total_amount: number
          advance_paid: boolean
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          consumer_id?: string | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          access_token?: string
          status?: string
          delivery_address: string
          delivery_city: string
          delivery_state: string
          delivery_pincode: string
          total_amount: number
          advance_paid?: boolean
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          consumer_id?: string | null
          guest_email?: string | null
          guest_name?: string | null
          guest_phone?: string | null
          access_token?: string
          status?: string
          delivery_address?: string
          delivery_city?: string
          delivery_state?: string
          delivery_pincode?: string
          total_amount?: number
          advance_paid?: boolean
          created_at?: string
          updated_at?: string
        }
        Relationships: []
      }
      order_items: {
        Row: {
          id: string
          order_id: string
          product_id: string
          farmer_id: string
          quantity: number
          unit_price: number
          product_name: string
          created_at: string
        }
        Insert: {
          id?: string
          order_id: string
          product_id: string
          farmer_id: string
          quantity: number
          unit_price: number
          product_name: string
          created_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          product_id?: string
          farmer_id?: string
          quantity?: number
          unit_price?: number
          product_name?: string
          created_at?: string
        }
        Relationships: [
          { foreignKeyName: "order_items_order_id_fkey"; columns: ["order_id"]; isOneToOne: false; referencedRelation: "orders"; referencedColumns: ["id"] },
          { foreignKeyName: "order_items_product_id_fkey"; columns: ["product_id"]; isOneToOne: false; referencedRelation: "products"; referencedColumns: ["id"] },
        ]
      }
      order_shipments: {
        Row: {
          id: string
          order_id: string
          carrier: string | null
          tracking_number: string | null
          tracking_url: string | null
          status: string
          sla_promised_at: string | null
          last_note: string | null
          created_at: string
          updated_at: string
        }
        Insert: {
          id?: string
          order_id: string
          carrier?: string | null
          tracking_number?: string | null
          tracking_url?: string | null
          status?: string
          sla_promised_at?: string | null
          last_note?: string | null
          created_at?: string
          updated_at?: string
        }
        Update: {
          id?: string
          order_id?: string
          carrier?: string | null
          tracking_number?: string | null
          tracking_url?: string | null
          status?: string
          sla_promised_at?: string | null
          last_note?: string | null
          created_at?: string
          updated_at?: string
        }
        Relationships: [
          { foreignKeyName: "order_shipments_order_id_fkey"; columns: ["order_id"]; isOneToOne: true; referencedRelation: "orders"; referencedColumns: ["id"] },
        ]
      }
      saved_addresses: {
        Row: {
          id: string
          user_id: string
          label: string
          recipient_name: string | null
          line1: string
          city: string
          state: string
          pincode: string
          phone: string | null
          is_default: boolean
          created_at: string
        }
        Insert: {
          id?: string
          user_id: string
          label?: string
          recipient_name?: string | null
          line1: string
          city: string
          state: string
          pincode: string
          phone?: string | null
          is_default?: boolean
          created_at?: string
        }
        Update: {
          id?: string
          user_id?: string
          label?: string
          recipient_name?: string | null
          line1?: string
          city?: string
          state?: string
          pincode?: string
          phone?: string | null
          is_default?: boolean
          created_at?: string
        }
        Relationships: []
      }
      prime_memberships: {
        Row: {
          amount_paid: number
          consumer_id: string
          farmer_id: string
          id: string
          is_refunded: boolean | null
          purchase_deadline: string
          purchased_at: string
          refund_amount: number | null
        }
        Insert: {
          amount_paid?: number
          consumer_id: string
          farmer_id: string
          id?: string
          is_refunded?: boolean | null
          purchase_deadline: string
          purchased_at?: string
          refund_amount?: number | null
        }
        Update: {
          amount_paid?: number
          consumer_id?: string
          farmer_id?: string
          id?: string
          is_refunded?: boolean | null
          purchase_deadline?: string
          purchased_at?: string
          refund_amount?: number | null
        }
        Relationships: [
          {
            foreignKeyName: "prime_memberships_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
        ]
      }
      product_feedback: {
        Row: {
          comment: string | null
          consumer_id: string
          created_at: string
          id: string
          product_id: string
          rating: number
        }
        Insert: {
          comment?: string | null
          consumer_id: string
          created_at?: string
          id?: string
          product_id: string
          rating: number
        }
        Update: {
          comment?: string | null
          consumer_id?: string
          created_at?: string
          id?: string
          product_id?: string
          rating?: number
        }
        Relationships: [
          {
            foreignKeyName: "product_feedback_product_id_fkey"
            columns: ["product_id"]
            isOneToOne: false
            referencedRelation: "products"
            referencedColumns: ["id"]
          },
        ]
      }
      products: {
        Row: {
          category: string
          created_at: string
          description: string | null
          expires_at: string
          farmer_id: string
          features: string[] | null
          grade: string | null
          harvest_date: string | null
          id: string
          image_url: string | null
          is_active: boolean | null
          is_negotiable: boolean | null
          moisture_content: number | null
          name: string
          origin: string | null
          price: number
          purity: number | null
          quantity: string
          unit: string
          updated_at: string
          validity_days: number
        }
        Insert: {
          category: string
          created_at?: string
          description?: string | null
          expires_at: string
          farmer_id: string
          features?: string[] | null
          grade?: string | null
          harvest_date?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_negotiable?: boolean | null
          moisture_content?: number | null
          name: string
          origin?: string | null
          price: number
          purity?: number | null
          quantity: string
          unit: string
          updated_at?: string
          validity_days: number
        }
        Update: {
          category?: string
          created_at?: string
          description?: string | null
          expires_at?: string
          farmer_id?: string
          features?: string[] | null
          grade?: string | null
          harvest_date?: string | null
          id?: string
          image_url?: string | null
          is_active?: boolean | null
          is_negotiable?: boolean | null
          moisture_content?: number | null
          name?: string
          origin?: string | null
          price?: number
          purity?: number | null
          quantity?: string
          unit?: string
          updated_at?: string
          validity_days?: number
        }
        Relationships: [
          {
            foreignKeyName: "products_farmer_id_fkey"
            columns: ["farmer_id"]
            isOneToOne: false
            referencedRelation: "farmers"
            referencedColumns: ["id"]
          },
        ]
      }
      profiles: {
        Row: {
          created_at: string
          email: string | null
          full_name: string | null
          id: string
          phone: string | null
          updated_at: string
          user_id: string
        }
        Insert: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id: string
        }
        Update: {
          created_at?: string
          email?: string | null
          full_name?: string | null
          id?: string
          phone?: string | null
          updated_at?: string
          user_id?: string
        }
        Relationships: []
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      get_farmers_near_me: {
        Args: {
          radius_km?: number
          user_lat?: number
          user_lng?: number
        }
        Returns: {
          id: string
          full_name: string
          farmer_display_id: string
          village: string | null
          district: string | null
          address: string
          contact_number: string
          distance_km: number
        }[]
      }
      get_guest_order_public: {
        Args: { p_order_id: string; p_access_token: string }
        Returns: Json
      }
      farmer_upsert_order_shipment: {
        Args: {
          p_order_id: string
          p_carrier?: string | null
          p_tracking_number?: string | null
          p_tracking_url?: string | null
          p_status?: string
          p_sla_promised_at?: string | null
          p_last_note?: string | null
        }
        Returns: undefined
      }
    }
    Enums: {
      app_role: "admin" | "consumer" | "farmer"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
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
    : never = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "consumer", "farmer"],
    },
  },
} as const
