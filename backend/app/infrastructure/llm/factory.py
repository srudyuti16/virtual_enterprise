from typing import Optional
from app.config import settings
from app.infrastructure.llm.base import LLMProviderInterface
from app.infrastructure.llm.ollama import OllamaProvider
from app.infrastructure.llm.mock import MockLLMProvider

_provider_instance: Optional[LLMProviderInterface] = None


def get_llm_provider(force_provider: Optional[str] = None) -> LLMProviderInterface:
    """Return the configured LLM provider instance."""
    global _provider_instance

    if _provider_instance is not None and force_provider is None:
        return _provider_instance

    provider_type = (force_provider or settings.LLM_PROVIDER).lower()

    if provider_type == "mock":
        _provider_instance = MockLLMProvider()
        return _provider_instance

    if _provider_instance is None or force_provider is not None:
        _provider_instance = OllamaProvider(
            base_url=settings.OLLAMA_BASE_URL,
            default_model=settings.OLLAMA_MODEL,
            timeout_seconds=settings.LLM_TIMEOUT_SECONDS,
            fallback_to_mock=settings.LLM_FALLBACK_TO_MOCK,
        )

    return _provider_instance


def set_llm_provider(provider: LLMProviderInterface) -> None:
    """Override the active LLM provider instance (primarily for testing)."""
    global _provider_instance
    _provider_instance = provider
