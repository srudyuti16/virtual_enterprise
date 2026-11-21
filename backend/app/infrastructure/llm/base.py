from abc import ABC, abstractmethod
from typing import Any, Dict, Optional


class LLMError(Exception):
    """Base exception for LLM operations."""
    pass


class LLMConnectionError(LLMError):
    """Raised when the LLM service endpoint is unreachable."""
    pass


class LLMTimeoutError(LLMError):
    """Raised when inference exceeds configured timeout."""
    pass


class LLMParsingError(LLMError):
    """Raised when LLM response cannot be parsed into structured format."""
    pass


class LLMProviderInterface(ABC):
    """Provider-independent interface for Large Language Model backends."""

    @abstractmethod
    async def generate_json(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.2,
    ) -> Dict[str, Any]:
        """Generate structured JSON output from the model."""
        pass

    @abstractmethod
    async def generate_text(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.7,
    ) -> str:
        """Generate raw text output from the model."""
        pass

    @abstractmethod
    async def check_health(self) -> bool:
        """Check if the LLM provider service is available and healthy."""
        pass
