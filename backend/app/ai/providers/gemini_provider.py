import time
import json
import re
from typing import Optional, Dict, Any
from app.ai.providers.base import LLMProvider, TicketAnalysis, DraftContext, DraftResult
from app.ai.providers.mock_provider import MockLLMProvider
from app.ai.prompts import (
    ANALYSIS_SYSTEM_PROMPT, ANALYSIS_USER_TEMPLATE,
    DRAFT_SYSTEM_PROMPT, DRAFT_USER_TEMPLATE,
    REPLY_TONE_DESCRIPTIONS
)
from app.core.config import settings
from app.core.logging import logger
from app.schemas.common import DraftConfidence, Category, Priority, Sentiment

try:
    from google import genai
    from google.genai import types
except ImportError:
    genai = None
    types = None


class GeminiProvider:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or settings.GEMINI_API_KEY
        self.mock_fallback = MockLLMProvider()
        self.primary_model = settings.GEMINI_GENERATION_MODEL or "gemini-3.1-flash-lite"
        self.fallback_models = ["gemini-flash-lite-latest", "gemini-flash-latest"]
        
        if not self.api_key or not genai:
            logger.warning("No Gemini API key found or google-genai package missing. Falling back to MockLLMProvider.")
            self.client = None
        else:
            self.client = genai.Client(api_key=self.api_key)

    def _generate_with_fallback(self, system_instruction: str, prompt: str, schema_class: Any) -> Optional[str]:
        if not self.client:
            return None

        candidate_models = [self.primary_model] + [m for m in self.fallback_models if m != self.primary_model]
        
        for model_name in candidate_models:
            for attempt in range(settings.LLM_MAX_RETRIES + 1):
                try:
                    config_args: Dict[str, Any] = {
                        "system_instruction": system_instruction,
                        "response_mime_type": "application/json",
                        "temperature": 0.1,
                    }
                    if schema_class:
                        config_args["response_schema"] = schema_class

                    config = types.GenerateContentConfig(**config_args)
                    response = self.client.models.generate_content(
                        model=model_name,
                        contents=prompt,
                        config=config
                    )
                    if response and response.text:
                        return response.text
                except Exception as e:
                    err_msg = str(e)
                    logger.warning(f"Gemini generation with {model_name} attempt {attempt+1} failed: {err_msg[:120]}")
                    if "503" in err_msg or "high demand" in err_msg or "404" in err_msg:
                        # Break out of retry loop for this model to try the next fallback model
                        break
                    time.sleep(1.0)
        return None

    def analyze_ticket(self, subject: str, customer_name: str, body: str, company_name: str = "Brightly") -> TicketAnalysis:
        if not self.client:
            return self.mock_fallback.analyze_ticket(subject, customer_name, body, company_name)

        system_prompt = ANALYSIS_SYSTEM_PROMPT.format(company_name=company_name) + (
            "\n\nYou MUST return a JSON object with fields: "
            "category (one of: billing, technical_issue, account_access, feature_request, refund_cancellation, general_inquiry), "
            "priority (one of: urgent, high, medium, low), "
            "sentiment (one of: positive, neutral, negative), "
            "sentiment_score (float between -1.0 and 1.0), "
            "summary (concise single sentence, max 280 chars), "
            "language (2-letter ISO code like en, es, fr), "
            "confidence (float between 0.0 and 1.0), "
            "requires_human_review (boolean), "
            "review_reason (null or brief reason), "
            "is_spam (boolean), "
            "entities (object with order_or_invoice_ids: list of strings, product_areas: list of strings)"
        )

        user_message = ANALYSIS_USER_TEMPLATE.format(
            subject=subject,
            customer_name=customer_name,
            body=body[:6000]
        )

        raw_json = self._generate_with_fallback(system_prompt, user_message, None)
        if raw_json:
            try:
                # Clean any markdown code fences if present
                clean_json = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_json.strip())
                data = json.loads(clean_json)
                
                # Sanitize category and priority enums
                cat_val = str(data.get("category", "general_inquiry")).lower().replace(" ", "_").replace("-", "_")
                if cat_val not in [c.value for c in Category]:
                    cat_val = "general_inquiry"

                prio_val = str(data.get("priority", "medium")).lower()
                if prio_val not in [p.value for p in Priority]:
                    prio_val = "medium"

                sent_val = str(data.get("sentiment", "neutral")).lower()
                if sent_val not in [s.value for s in Sentiment]:
                    sent_val = "neutral"

                entities = data.get("entities", {})
                if not isinstance(entities, dict):
                    entities = {"order_or_invoice_ids": [], "product_areas": []}

                return TicketAnalysis(
                    category=Category(cat_val),
                    priority=Priority(prio_val),
                    sentiment=Sentiment(sent_val),
                    sentiment_score=float(data.get("sentiment_score", 0.0)),
                    summary=str(data.get("summary", subject))[:280],
                    language=str(data.get("language", "en")),
                    confidence=float(data.get("confidence", 0.85)),
                    requires_human_review=bool(data.get("requires_human_review", False)),
                    review_reason=data.get("review_reason"),
                    is_spam=bool(data.get("is_spam", False)),
                    entities={
                        "order_or_invoice_ids": list(entities.get("order_or_invoice_ids", [])),
                        "product_areas": list(entities.get("product_areas", []))
                    }
                )
            except Exception as parse_err:
                logger.error(f"Failed to parse Gemini analysis JSON: {parse_err}. Content: {raw_json[:200]}")

        logger.warning("Gemini analysis failed or unparseable. Falling back to MockLLMProvider.")
        fallback = self.mock_fallback.analyze_ticket(subject, customer_name, body, company_name)
        fallback.requires_human_review = True
        fallback.review_reason = "AI analysis fallback used"
        return fallback

    def draft_reply(self, ctx: DraftContext) -> DraftResult:
        if not self.client:
            return self.mock_fallback.draft_reply(ctx)

        tone_desc = REPLY_TONE_DESCRIPTIONS.get(ctx.reply_tone, REPLY_TONE_DESCRIPTIONS["friendly"])
        system_prompt = DRAFT_SYSTEM_PROMPT.format(
            support_brand=ctx.support_brand,
            reply_tone_description=tone_desc,
            signature=ctx.signature,
            language=ctx.language
        ) + (
            "\n\nYou MUST return a JSON object with fields: "
            "reply_body (string with the complete customer reply including greeting and signature), "
            "confidence (one of: high, medium, low), "
            "sources_used (list of document titles or chunk ids cited in the response), "
            "missing_information (list of questions or details that could not be verified in the knowledge base), "
            "suggested_internal_note (null or string with advice for the support agent)"
        )

        kb_chunks_text = []
        for c in ctx.retrieved_chunks:
            kb_chunks_text.append(
                f'<chunk id="{c.get("chunk_id", "")}" document="{c.get("document_title", "")}" similarity="{c.get("similarity", 0.0):.2f}">\n'
                f'{c.get("content", "")}\n</chunk>'
            )
        kb_context = "\n\n".join(kb_chunks_text) if kb_chunks_text else "No relevant knowledge base articles were found."

        thread_lines = []
        for m in ctx.thread_messages:
            if not m.get("is_internal_note"):
                sender = m.get("sender_type", "customer")
                timestamp = str(m.get("created_at", ""))
                body = m.get("body", "")
                thread_lines.append(f"[{sender}] {timestamp}: {body}")
        thread_history = "\n".join(thread_lines)

        user_message = DRAFT_USER_TEMPLATE.format(
            reference=ctx.reference,
            category=ctx.category,
            priority=ctx.priority,
            sentiment=ctx.sentiment,
            customer_name=ctx.customer_name,
            kb_context=kb_context,
            thread_history=thread_history
        )

        start_time = time.time()
        raw_json = self._generate_with_fallback(system_prompt, user_message, None)
        latency_ms = int((time.time() - start_time) * 1000)

        if raw_json:
            try:
                clean_json = re.sub(r"^```(?:json)?\s*|\s*```$", "", raw_json.strip())
                data = json.loads(clean_json)

                conf_val = str(data.get("confidence", "medium")).lower()
                if conf_val not in [c.value for c in DraftConfidence]:
                    conf_val = "medium"

                return DraftResult(
                    reply_body=str(data.get("reply_body", "")),
                    confidence=DraftConfidence(conf_val),
                    sources_used=list(data.get("sources_used", [])),
                    missing_information=list(data.get("missing_information", [])),
                    suggested_internal_note=data.get("suggested_internal_note"),
                    model=self.primary_model,
                    latency_ms=latency_ms,
                    input_tokens=0,
                    output_tokens=0
                )
            except Exception as parse_err:
                logger.error(f"Failed to parse Gemini draft JSON: {parse_err}. Content: {raw_json[:200]}")

        logger.warning("Gemini draft failed or unparseable. Falling back to MockLLMProvider.")
        return self.mock_fallback.draft_reply(ctx)
