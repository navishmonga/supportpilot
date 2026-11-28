from typing import Protocol, List, Dict, Any, Optional
from pydantic import BaseModel, Field
from app.schemas.common import Category, Priority, Sentiment, DraftConfidence


class TicketAnalysis(BaseModel):
    category: Category
    priority: Priority
    sentiment: Sentiment
    sentiment_score: float = Field(..., ge=-1.0, le=1.0)
    summary: str = Field(..., max_length=280)
    language: str
    confidence: float = Field(..., ge=0.0, le=1.0)
    requires_human_review: bool
    review_reason: Optional[str] = None
    is_spam: bool
    entities: Dict[str, List[str]] = Field(default_factory=lambda: {"order_or_invoice_ids": [], "product_areas": []})


class DraftContext(BaseModel):
    reference: str
    subject: str
    customer_name: str
    category: str
    priority: str
    sentiment: str
    language: str = "en"
    retrieved_chunks: List[Dict[str, Any]] = []
    thread_messages: List[Dict[str, Any]] = []
    company_name: str = "Brightly"
    support_brand: str = "Brightly Support"
    reply_tone: str = "friendly"
    signature: str = "Best regards,\nBrightly Support Team"


class DraftResult(BaseModel):
    reply_body: str
    confidence: DraftConfidence
    sources_used: List[str] = []
    missing_information: List[str] = []
    suggested_internal_note: Optional[str] = None
    model: str = "mock"
    latency_ms: int = 0
    input_tokens: int = 0
    output_tokens: int = 0


class LLMProvider(Protocol):
    def analyze_ticket(self, subject: str, customer_name: str, body: str, company_name: str = "Brightly") -> TicketAnalysis:
        ...

    def draft_reply(self, ctx: DraftContext) -> DraftResult:
        ...
