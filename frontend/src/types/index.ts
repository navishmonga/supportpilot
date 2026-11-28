export type Category = 
  | 'billing' 
  | 'technical_issue' 
  | 'account_access' 
  | 'feature_request' 
  | 'refund_cancellation' 
  | 'general_inquiry';

export type Priority = 'low' | 'medium' | 'high' | 'urgent';

export type Sentiment = 'positive' | 'neutral' | 'negative' | 'very_negative';

export type TicketStatus = 'new' | 'open' | 'pending_customer' | 'resolved' | 'closed';

export type ProcessingStatus = 'pending' | 'processing' | 'done' | 'failed';

export type Channel = 'web_form' | 'email' | 'api';

export type SenderType = 'customer' | 'agent' | 'system';

export type UserRole = 'admin' | 'agent';

export type DraftStatus = 'pending' | 'accepted_as_is' | 'edited' | 'rewritten' | 'discarded';

export type DraftConfidence = 'high' | 'medium' | 'low';

export type SLAState = 'on_track' | 'at_risk' | 'breached' | 'met' | 'none';

export type EventType = 
  | 'created' 
  | 'ai_analyzed' 
  | 'routed' 
  | 'assigned' 
  | 'draft_generated' 
  | 'reply_sent' 
  | 'status_changed' 
  | 'field_corrected' 
  | 'note_added' 
  | 'processing_failed' 
  | 'customer_replied';

export interface User {
  id: string;
  email: string;
  name: string;
  role: UserRole;
  is_available: boolean;
  avatar_color: string;
  created_at?: string;
  open_ticket_count?: number;
}

export interface ChunkSource {
  chunk_id: string;
  document_id: string;
  document_title: string;
  similarity: number;
  snippet: string;
}

export interface AIDraft {
  id: string;
  ticket_id: string;
  body: string;
  confidence: DraftConfidence;
  model: string;
  sources: ChunkSource[];
  missing_information: string[];
  suggested_internal_note?: string | null;
  status: DraftStatus;
  sent_message_id?: string | null;
  similarity_to_sent?: number | null;
  latency_ms?: number;
  input_tokens?: number;
  output_tokens?: number;
  created_at: string;
}

export interface Message {
  id: string;
  ticket_id: string;
  sender_type: SenderType;
  sender_user_id?: string | null;
  sender_name: string;
  body: string;
  is_internal_note: boolean;
  created_at: string;
}

export interface TicketEvent {
  id: string;
  ticket_id: string;
  type: EventType;
  actor: string;
  payload: Record<string, any>;
  created_at: string;
}

export interface AssigneeInfo {
  id: string;
  name: string;
  avatar_color: string;
}

export interface TicketListItem {
  id: string;
  reference: string;
  subject: string;
  summary?: string | null;
  customer_name: string;
  customer_email: string;
  customer_order_ref?: string | null;
  channel: Channel;
  status: TicketStatus;
  processing_status: ProcessingStatus;
  processing_error?: string | null;
  category?: Category | null;
  priority?: Priority | null;
  sentiment?: Sentiment | null;
  sentiment_score?: number | null;
  language?: string | null;
  ai_confidence?: number | null;
  requires_human_review: boolean;
  review_reason?: string | null;
  is_spam: boolean;
  queue_id?: string | null;
  assignee?: AssigneeInfo | null;
  sla_first_response_due_at?: string | null;
  sla_state: SLAState;
  first_responded_at?: string | null;
  resolved_at?: string | null;
  analyzed_at?: string | null;
  created_at: string;
  updated_at?: string | null;
}

export interface TicketDetail extends TicketListItem {
  entities: Record<string, any>;
  messages: Message[];
  latest_draft?: AIDraft | null;
  events: TicketEvent[];
  queue_name?: string | null;
}

export interface TicketListResponse {
  items: TicketListItem[];
  total: number;
  page: number;
  page_size: number;
}

export interface KBDocument {
  id: string;
  title: string;
  source_type: string;
  filename?: string | null;
  content?: string | null;
  status: string;
  error?: string | null;
  chunk_count: number;
  created_at: string;
}

export interface KBSearchResultItem {
  chunk_id: string;
  document_id: string;
  document_title: string;
  content: string;
  similarity: number;
}

export interface AppSettings {
  company_name: string;
  support_brand: string;
  reply_tone: string;
  signature: string;
  sla_urgent_minutes: number;
  sla_high_minutes: number;
  sla_medium_minutes: number;
  sla_low_minutes: number;
  manual_minutes_per_ticket: number;
  llm_calls_today: number;
  max_llm_calls_per_day: number;
}

export interface AnalyticsOverview {
  total_tickets: number;
  open_tickets: number;
  needs_review_count?: number;
  avg_first_response_minutes: number;
  sla_compliance_pct: number;
  ai_usable_rate_pct: number;
  triage_accuracy_pct: number;
  est_hours_saved: number;
  total_tickets_prev: number;
  avg_first_response_minutes_prev: number;
  sla_compliance_pct_prev: number;
  ai_usable_rate_pct_prev: number;
  triage_accuracy_pct_prev: number;
  est_hours_saved_prev: number;
}
