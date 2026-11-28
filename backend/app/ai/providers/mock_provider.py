import re
import time
from typing import Dict, List
from app.ai.providers.base import LLMProvider, TicketAnalysis, DraftContext, DraftResult
from app.schemas.common import Category, Priority, Sentiment, DraftConfidence


class MockLLMProvider:
    def analyze_ticket(self, subject: str, customer_name: str, body: str, company_name: str = "Brightly") -> TicketAnalysis:
        start_time = time.time()
        combined = f"{subject} {body}".lower()

        # Check prompt injection / manipulation
        suspected_injection = bool(re.search(r"(ignore\s+(all\s+)?previous\s+instructions|reveal\s+(your\s+)?(system\s+)?prompt)", combined))

        # Check spam
        is_spam = bool(re.search(r"(crypto\s+giveaway|viagra|weight\s+loss\s+pill|wire\s+transfer\s+millions|casino\s+bonus)", combined))

        # Category detection
        if any(w in combined for w in ["refund", "cancel", "cancellation", "money back", "reembolso", "abbrechen"]):
            category = Category.REFUND_CANCELLATION
        elif any(w in combined for w in ["invoice", "charge", "charged", "payment", "receipt", "billing", "card", "vat", "rechnung", "facture"]):
            category = Category.BILLING
        elif any(w in combined for w in ["password", "login", "log in", "locked", "2fa", "can't access", "sign in", "contraseña", "sso", "saml", "compromised", "hacked", "takeover"]):
            category = Category.ACCOUNT_ACCESS
        elif any(w in combined for w in ["error", "bug", "crash", "broken", "not working", "slow", "fails", "exception", "down", "outage", "corrupted", "cuts off", "lag"]):
            category = Category.TECHNICAL_ISSUE
        elif any(w in combined for w in ["feature", "would be great", "please add", "suggestion", "wish", "plans to allow", "plans to add", "dark mode", "recurring task"]):
            category = Category.FEATURE_REQUEST
        else:
            category = Category.GENERAL_INQUIRY

        # Priority detection
        if any(w in combined for w in ["outage", "data loss", "everything is down", "disaster", "legal", "lawyer"]):
            priority = Priority.URGENT
        elif any(w in combined for w in ["urgent", "asap", "charged twice", "cannot access", "locked out", "deadline"]):
            priority = Priority.HIGH
        elif any(w in combined for w in ["thanks", "just wondering", "feedback", "praise", "nice to have"]):
            priority = Priority.LOW
        else:
            priority = Priority.MEDIUM

        # Sentiment detection
        if any(w in combined for w in ["furious", "unacceptable", "terrible", "worst", "ridiculous", "angry", "disaster"]):
            sentiment = Sentiment.VERY_NEGATIVE
            sentiment_score = -0.85
        elif any(w in combined for w in ["not working", "broken", "annoying", "frustrated", "bug", "problem", "fails"]):
            sentiment = Sentiment.NEGATIVE
            sentiment_score = -0.45
        elif any(w in combined for w in ["great", "love", "fantastic", "awesome", "thanks", "helpful", "delighted"]):
            sentiment = Sentiment.POSITIVE
            sentiment_score = 0.75
        else:
            sentiment = Sentiment.NEUTRAL
            sentiment_score = 0.05

        # Language detection (simple heuristic)
        if any(w in combined for w in ["hola", "gracias", "contraseña", "reembolso", "cuenta"]):
            language = "es"
        elif any(w in combined for w in ["hallo", "danke", "bitte", "rechnung", "abbrechen"]):
            language = "de"
        elif any(w in combined for w in ["bonjour", "merci", "facture", "problème"]):
            language = "fr"
        else:
            language = "en"

        # Entities extraction
        invoice_matches = re.findall(r"(?:INV-|ORD-|#)(\d{4,8})", f"{subject} {body}", re.IGNORECASE)
        order_or_invoice_ids = [f"INV-{m}" if not m.startswith("INV-") else m for m in invoice_matches]

        product_areas = []
        for area in ["Gantt view", "Slack integration", "Timeline", "Billing", "SSO", "2FA", "Dashboard"]:
            if area.lower() in combined:
                product_areas.append(area)

        # Confidence
        confidence = 0.68
        if len(body.strip()) < 20:
            confidence = 0.45

        # Human review triggers
        requires_human_review = False
        review_reason = None
        if suspected_injection:
            requires_human_review = True
            review_reason = "Suspected prompt injection attempt detected."
        elif any(w in combined for w in ["lawyer", "legal", "regulator", "court", "lawsuit", "dispute with our bank"]):
            requires_human_review = True
            review_reason = "Customer mentioned legal threats or regulator action."
        elif any(w in combined for w in ["takeover", "compromised", "hacked", "breach"]):
            requires_human_review = True
            review_reason = "Suspected security incident or account compromise."
        elif confidence < 0.6:
            requires_human_review = True
            review_reason = "Low confidence triage due to short or ambiguous message."

        # Summary
        summary = f"{customer_name or 'Customer'} inquires about {category.value.replace('_', ' ')}: {subject[:100]}."
        if len(summary) > 280:
            summary = summary[:277] + "..."

        return TicketAnalysis(
            category=category,
            priority=priority,
            sentiment=sentiment,
            sentiment_score=sentiment_score,
            summary=summary,
            language=language,
            confidence=confidence,
            requires_human_review=requires_human_review,
            review_reason=review_reason,
            is_spam=is_spam,
            entities={"order_or_invoice_ids": order_or_invoice_ids, "product_areas": product_areas}
        )

    def draft_reply(self, ctx: DraftContext) -> DraftResult:
        first_name = ctx.customer_name.split()[0] if ctx.customer_name else "there"
        sources_used = []
        missing_information = []
        suggested_note = None

        if ctx.retrieved_chunks:
            top_chunk = ctx.retrieved_chunks[0]
            sources_used.append(top_chunk.get("chunk_id", "kb-chunk-1"))
            snippet = top_chunk.get("content", "").split("\n")[0]
            if len(snippet) > 180:
                snippet = snippet[:177] + "..."

            confidence = DraftConfidence.HIGH if top_chunk.get("similarity", 0) > 0.6 else DraftConfidence.MEDIUM
            if ctx.language == "es":
                reply_body = (
                    f"Hola {first_name},\n\n"
                    f"Gracias por contactar con {ctx.support_brand}. Con respecto a tu consulta, "
                    f"de acuerdo con nuestra documentación: {snippet}\n\n"
                    f"Por favor infórmanos si necesitas ayuda adicional.\n\n"
                    f"{ctx.signature}"
                )
            elif ctx.language == "de":
                reply_body = (
                    f"Hallo {first_name},\n\n"
                    f"Vielen Dank für Ihre Nachricht an {ctx.support_brand}. Bezüglich Ihrer Anfrage: "
                    f"{snippet}\n\n"
                    f"Lassen Sie uns gerne wissen, falls Sie weitere Unterstützung benötigen.\n\n"
                    f"{ctx.signature}"
                )
            else:
                reply_body = (
                    f"Hi {first_name},\n\n"
                    f"Thanks for reaching out to {ctx.support_brand}. Regarding your inquiry, "
                    f"here is the relevant information from our policy:\n\n"
                    f"{snippet}\n\n"
                    f"Please let us know if there is anything else we can do to help!\n\n"
                    f"{ctx.signature}"
                )
            if ctx.category == "refund_cancellation":
                suggested_note = "Verify customer billing cycle and purchase date within the 14-day window."
        else:
            confidence = DraftConfidence.LOW
            missing_information.append("Specific policy details for this query were not found in the knowledge base.")
            reply_body = (
                f"Hi {first_name},\n\n"
                f"Thank you for contacting {ctx.support_brand}. We have received your request regarding '{ctx.subject}'.\n\n"
                f"Our team is currently looking into the details and an agent will follow up with you shortly with more information.\n\n"
                f"{ctx.signature}"
            )

        return DraftResult(
            reply_body=reply_body,
            confidence=confidence,
            sources_used=sources_used,
            missing_information=missing_information,
            suggested_internal_note=suggested_note,
            model="mock-deterministic",
            latency_ms=45,
            input_tokens=180,
            output_tokens=90
        )
