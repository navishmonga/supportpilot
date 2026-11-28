from enum import Enum


class Category(str, Enum):
    BILLING = "billing"
    TECHNICAL_ISSUE = "technical_issue"
    ACCOUNT_ACCESS = "account_access"
    FEATURE_REQUEST = "feature_request"
    REFUND_CANCELLATION = "refund_cancellation"
    GENERAL_INQUIRY = "general_inquiry"


class Priority(str, Enum):
    LOW = "low"
    MEDIUM = "medium"
    HIGH = "high"
    URGENT = "urgent"


class Sentiment(str, Enum):
    POSITIVE = "positive"
    NEUTRAL = "neutral"
    NEGATIVE = "negative"
    VERY_NEGATIVE = "very_negative"


class TicketStatus(str, Enum):
    NEW = "new"
    OPEN = "open"
    PENDING_CUSTOMER = "pending_customer"
    RESOLVED = "resolved"
    CLOSED = "closed"


class ProcessingStatus(str, Enum):
    PENDING = "pending"
    PROCESSING = "processing"
    DONE = "done"
    FAILED = "failed"


class Channel(str, Enum):
    WEB_FORM = "web_form"
    EMAIL = "email"
    API = "api"


class SenderType(str, Enum):
    CUSTOMER = "customer"
    AGENT = "agent"
    SYSTEM = "system"


class UserRole(str, Enum):
    ADMIN = "admin"
    AGENT = "agent"


class DraftStatus(str, Enum):
    PENDING = "pending"
    ACCEPTED_AS_IS = "accepted_as_is"
    EDITED = "edited"
    REWRITTEN = "rewritten"
    DISCARDED = "discarded"


class DraftConfidence(str, Enum):
    HIGH = "high"
    MEDIUM = "medium"
    LOW = "low"


class SLAState(str, Enum):
    ON_TRACK = "on_track"
    AT_RISK = "at_risk"
    BREACHED = "breached"
    MET = "met"
    NONE = "none"


class EventType(str, Enum):
    CREATED = "created"
    AI_ANALYZED = "ai_analyzed"
    ROUTED = "routed"
    ASSIGNED = "assigned"
    DRAFT_GENERATED = "draft_generated"
    REPLY_SENT = "reply_sent"
    STATUS_CHANGED = "status_changed"
    FIELD_CORRECTED = "field_corrected"
    NOTE_ADDED = "note_added"
    PROCESSING_FAILED = "processing_failed"
    CUSTOMER_REPLIED = "customer_replied"
