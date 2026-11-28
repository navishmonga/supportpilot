from app.core.config import settings
from app.ai.providers.base import LLMProvider
from app.ai.providers.mock_provider import MockLLMProvider
from app.ai.providers.anthropic_provider import AnthropicProvider
from app.ai.providers.gemini_provider import GeminiProvider
from app.ai.budget import check_and_increment
from app.core.logging import logger


def get_llm_provider() -> LLMProvider:
    if settings.LLM_PROVIDER == "gemini" and settings.GEMINI_API_KEY:
        if check_and_increment():
            return GeminiProvider(api_key=settings.GEMINI_API_KEY)
        else:
            logger.warning("Daily LLM budget cap reached. Using MockLLMProvider.")
            return MockLLMProvider()

    if settings.LLM_PROVIDER == "anthropic" and settings.ANTHROPIC_API_KEY:
        if check_and_increment():
            return AnthropicProvider(api_key=settings.ANTHROPIC_API_KEY)
        else:
            logger.warning("Daily LLM budget cap reached. Using MockLLMProvider.")
            return MockLLMProvider()

    return MockLLMProvider()
