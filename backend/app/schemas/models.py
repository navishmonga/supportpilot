from typing import List, Optional, Dict, Any
from pydantic import BaseModel, EmailStr, Field, model_validator, field_validator
from datetime import datetime
from app.schemas.common import (
    Category, Priority, Sentiment, TicketStatus, ProcessingStatus,
    Channel, SenderType, UserRole, DraftStatus, DraftConfidence, SLAState, EventType
)


# --- Auth & Users ---
class UserLogin(BaseModel):
    email: EmailStr
    password: str


class GoogleAuthRequest(BaseModel):
    credential: Optional[str] = None  # Google ID token
    code: Optional[str] = None        # Authorization code
    redirect_uri: Optional[str] = None


class UserResponse(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: UserRole
    is_available: bool = True
    avatar_color: str = "#10B981"
    created_at: Optional[datetime] = None


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserResponse


class AgentAvailabilityUpdate(BaseModel):
    is_available: bool


class AgentWithStats(UserResponse):
    open_ticket_count: int = 0


# --- Queues ---
class QueueResponse(BaseModel):
    id: str
    name: str
    slug: str
    categories: List[str] = []


# --- Messages ---
class MessageCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=10000)
    is_internal_note: bool = False


class MessageResponse(BaseModel):
    id: str
    ticket_id: str
    sender_type: SenderType
    sender_user_id: Optional[str] = None
    sender_name: str
    body: str
    is_internal_note: bool = False
    created_at: datetime


# --- AI Drafts ---
class ChunkSource(BaseModel):
    chunk_id: Optional[str] = None
    document_id: Optional[str] = None
    document_title: str = "Knowledge Base"
    similarity: float = 0.0
    snippet: Optional[str] = None
    content: Optional[str] = None

    @model_validator(mode="before")
    @classmethod
    def normalize_fields(cls, data: Any) -> Any:
        if isinstance(data, dict):
            if not data.get("snippet") and data.get("content"):
                data["snippet"] = data["content"]
            elif not data.get("content") and data.get("snippet"):
                data["content"] = data["snippet"]
            if not data.get("document_title"):
                data["document_title"] = "Knowledge Base"
        return data


class AIDraftResponse(BaseModel):
    id: str
    ticket_id: str
    body: str
    confidence: DraftConfidence
    model: str
    sources: List[ChunkSource] = []
    missing_information: List[str] = []
    suggested_internal_note: Optional[str] = None
    status: DraftStatus = DraftStatus.PENDING
    sent_message_id: Optional[str] = None
    similarity_to_sent: Optional[float] = None
    latency_ms: Optional[int] = None
    input_tokens: Optional[int] = None
    output_tokens: Optional[int] = None
    created_at: datetime


# --- Ticket Events ---
class TicketEventResponse(BaseModel):
    id: str
    ticket_id: str
    type: EventType
    actor: str
    payload: Dict[str, Any] = {}
    created_at: datetime


# --- Tickets ---
class TicketPublicCreate(BaseModel):
    customer_name: str = Field(..., max_length=100)
    customer_email: EmailStr
    subject: str = Field(..., max_length=200)
    message: str = Field(..., min_length=10, max_length=5000)
    order_ref: Optional[str] = None


class TicketPatch(BaseModel):
    status: Optional[TicketStatus] = None
    priority: Optional[Priority] = None
    category: Optional[Category] = None
    sentiment: Optional[Sentiment] = None
    assignee_id: Optional[str] = None
    queue_id: Optional[str] = None


class CustomerReplyRequest(BaseModel):
    body: str = Field(..., min_length=1, max_length=5000)


class AssigneeInfo(BaseModel):
    id: str
    name: str
    avatar_color: str = "#10B981"


class TicketListItem(BaseModel):
    id: str
    reference: str
    subject: str
    summary: Optional[str] = None
    customer_name: str
    customer_email: str
    customer_order_ref: Optional[str] = None
    channel: Channel
    status: TicketStatus
    processing_status: ProcessingStatus
    processing_error: Optional[str] = None
    category: Optional[Category] = None
    priority: Optional[Priority] = None
    sentiment: Optional[Sentiment] = None
    sentiment_score: Optional[float] = None
    language: Optional[str] = None
    ai_confidence: Optional[float] = None
    requires_human_review: bool = False
    review_reason: Optional[str] = None
    is_spam: bool = False
    queue_id: Optional[str] = None
    assignee: Optional[AssigneeInfo] = None
    sla_first_response_due_at: Optional[datetime] = None
    sla_state: SLAState = SLAState.NONE
    first_responded_at: Optional[datetime] = None
    resolved_at: Optional[datetime] = None
    analyzed_at: Optional[datetime] = None
    created_at: datetime
    updated_at: Optional[datetime] = None


class TicketListResponse(BaseModel):
    items: List[TicketListItem]
    total: int
    page: int
    page_size: int


class TicketDetailResponse(TicketListItem):
    entities: Dict[str, Any] = {}
    messages: List[MessageResponse] = []
    latest_draft: Optional[AIDraftResponse] = None
    events: List[TicketEventResponse] = []
    queue_name: Optional[str] = None


# --- Knowledge Base ---
class KBDocumentResponse(BaseModel):
    id: str
    title: str
    source_type: str
    filename: Optional[str] = None
    content: Optional[str] = None
    status: str
    error: Optional[str] = None
    chunk_count: int = 0
    created_at: datetime


class KBDocumentCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    content: str = Field(..., min_length=10)


class KBSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)


class KBSearchResultItem(BaseModel):
    chunk_id: str
    document_id: str
    document_title: str
    content: str
    similarity: float


# --- Settings ---
class AppSettingsResponse(BaseModel):
    company_name: str = "Brightly"
    support_brand: str = "Brightly Support"
    reply_tone: str = "friendly"
    signature: str = "Best regards,\nBrightly Support Team"
    sla_urgent_minutes: int = 60
    sla_high_minutes: int = 240
    sla_medium_minutes: int = 480
    sla_low_minutes: int = 1440
    manual_minutes_per_ticket: int = 6
    llm_calls_today: int = 0
    max_llm_calls_per_day: int = 300


class AppSettingsUpdate(BaseModel):
    company_name: Optional[str] = None
    support_brand: Optional[str] = None
    reply_tone: Optional[str] = None
    signature: Optional[str] = None
    sla_urgent_minutes: Optional[int] = Field(None, ge=1)
    sla_high_minutes: Optional[int] = Field(None, ge=1)
    sla_medium_minutes: Optional[int] = Field(None, ge=1)
    sla_low_minutes: Optional[int] = Field(None, ge=1)
    manual_minutes_per_ticket: Optional[int] = Field(None, ge=1)

    @field_validator("sla_urgent_minutes", "sla_high_minutes", "sla_medium_minutes", "sla_low_minutes", "manual_minutes_per_ticket")
    @classmethod
    def validate_positive_minutes(cls, v: Optional[int]) -> Optional[int]:
        if v is not None and v < 1:
            raise ValueError("Minutes must be at least 1")
        return v
