import time
import json
from typing import Optional
from app.ai.providers.base import LLMProvider, TicketAnalysis, DraftContext, DraftResult
from app.ai.providers.mock_provider import MockLLMProvider
from app.ai.prompts import (
    ANALYSIS_SYSTEM_PROMPT, ANALYSIS_USER_TEMPLATE, RECORD_TICKET_ANALYSIS_TOOL,
    DRAFT_SYSTEM_PROMPT, DRAFT_USER_TEMPLATE, RECORD_DRAFT_REPLY_TOOL,
    REPLY_TONE_DESCRIPTIONS
)
from app.core.config import settings
from app.core.logging import logger
from app.schemas.common import DraftConfidence

try:
    import anthropic
    from anthropic import Anthropic
except ImportError:
    anthropic = None
    Anthropic = None


class AnthropicProvider:
    def __init__(self, api_key: Optional[str] = None):
        self.api_key = api_key or settings.ANTHROPIC_API_KEY
        self.mock_fallback = MockLLMProvider()
        if not self.api_key or not Anthropic:
            logger.warning("No Anthropic API key found or anthropic package missing. Falling back to MockLLMProvider.")
            self.client = None
        else:
            self.client = Anthropic(api_key=self.api_key)

    def analyze_ticket(self, subject: str, customer_name: str, body: str, company_name: str = "Brightly") -> TicketAnalysis:
        if not self.client:
            return self.mock_fallback.analyze_ticket(subject, customer_name, body, company_name)

        system_prompt = ANALYSIS_SYSTEM_PROMPT.format(company_name=company_name)
        user_message = ANALYSIS_USER_TEMPLATE.format(
            subject=subject,
            customer_name=customer_name,
            body=body[:6000]
        )

        retries = settings.LLM_MAX_RETRIES
        delay = 1.0

        for attempt in range(retries + 1):
            try:
                response = self.client.messages.create(
                    model=settings.ANALYSIS_MODEL,
                    max_tokens=600,
                    system=system_prompt,
                    messages=[{"role": "user", "content": user_message}],
                    tools=[RECORD_TICKET_ANALYSIS_TOOL],
                    tool_choice={"type": "tool", "name": "record_ticket_analysis"},
                    timeout=settings.LLM_TIMEOUT_SECONDS,
                )

                for block in response.content:
                    if block.type == "tool_use" and block.name == "record_ticket_analysis":
                        return TicketAnalysis(**block.input)

                raise ValueError("No record_ticket_analysis tool use block in Anthropic response")

            except Exception as e:
                logger.warning(f"Anthropic analyze_ticket attempt {attempt + 1} failed: {e}")
                if attempt < retries:
                    time.sleep(delay)
                    delay *= 2.0
                else:
                    logger.error(f"All Anthropic triage attempts failed. Using mock fallback.")
                    analysis = self.mock_fallback.analyze_ticket(subject, customer_name, body, company_name)
                    analysis.requires_human_review = True
                    analysis.review_reason = "AI analysis unavailable — fallback used"
                    return analysis

    def draft_reply(self, ctx: DraftContext) -> DraftResult:
        if not self.client:
            return self.mock_fallback.draft_reply(ctx)

        tone_desc = REPLY_TONE_DESCRIPTIONS.get(ctx.reply_tone, REPLY_TONE_DESCRIPTIONS["friendly"])
        system_prompt = DRAFT_SYSTEM_PROMPT.format(
            support_brand=ctx.support_brand,
            reply_tone_description=tone_desc,
            signature=ctx.signature,
            language=ctx.language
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

        retries = settings.LLM_MAX_RETRIES
        delay = 1.0
        start_time = time.time()

        for attempt in range(retries + 1):
            try:
                response = self.client.messages.create(
                    model=settings.DRAFT_MODEL,
                    max_tokens=900,
                    system=system_prompt,
                    messages=[{"role": "user", "content": user_message}],
                    tools=[RECORD_DRAFT_REPLY_TOOL],
                    tool_choice={"type": "tool", "name": "record_draft_reply"},
                    timeout=settings.LLM_TIMEOUT_SECONDS,
                )

                latency_ms = int((time.time() - start_time) * 1000)
                input_tokens = response.usage.input_tokens if hasattr(response, "usage") else 0
                output_tokens = response.usage.output_tokens if hasattr(response, "usage") else 0

                for block in response.content:
                    if block.type == "tool_use" and block.name == "record_draft_reply":
                        data = block.input
                        return DraftResult(
                            reply_body=data["reply_body"],
                            confidence=DraftConfidence(data.get("confidence", "medium")),
                            sources_used=data.get("sources_used", []),
                            missing_information=data.get("missing_information", []),
                            suggested_internal_note=data.get("suggested_internal_note"),
                            model=settings.DRAFT_MODEL,
                            latency_ms=latency_ms,
                            input_tokens=input_tokens,
                            output_tokens=output_tokens
                        )

                raise ValueError("No record_draft_reply tool use block in response")

            except Exception as e:
                logger.warning(f"Anthropic draft_reply attempt {attempt + 1} failed: {e}")
                if attempt < retries:
                    time.sleep(delay)
                    delay *= 2.0
                else:
                    logger.error("All Anthropic draft attempts failed. Using mock fallback.")
                    return self.mock_fallback.draft_reply(ctx)
