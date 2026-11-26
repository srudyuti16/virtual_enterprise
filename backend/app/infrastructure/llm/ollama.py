import json
import logging
import re
from typing import Any, Dict, Optional
import httpx

logger = logging.getLogger(__name__)

from app.config import settings
from app.infrastructure.llm.base import (
    LLMConnectionError,
    LLMParsingError,
    LLMProviderInterface,
    LLMTimeoutError,
)


class OllamaProvider(LLMProviderInterface):
    """Production Ollama LLM provider implementing the unified provider interface."""

    def __init__(
        self,
        base_url: Optional[str] = None,
        default_model: Optional[str] = None,
        timeout_seconds: Optional[int] = None,
        fallback_to_mock: Optional[bool] = None,
    ):
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.default_model = default_model or settings.OLLAMA_MODEL
        self.timeout = timeout_seconds or settings.LLM_TIMEOUT_SECONDS
        self.fallback_to_mock = (
            fallback_to_mock
            if fallback_to_mock is not None
            else getattr(settings, "LLM_FALLBACK_TO_MOCK", True)
        )

    def _extract_json_from_text(self, text: str) -> Dict[str, Any]:
        """Robustly extract and parse a JSON dictionary from raw model text."""
        cleaned = text.strip()
        # Remove Markdown code blocks if present
        if cleaned.startswith("```json"):
            cleaned = cleaned[7:]
        elif cleaned.startswith("```"):
            cleaned = cleaned[3:]
        if cleaned.endswith("```"):
            cleaned = cleaned[:-3]
        cleaned = cleaned.strip()

        # Try direct parse
        try:
            return json.loads(cleaned)
        except json.JSONDecodeError:
            pass

        # Search for first opening brace and last closing brace
        match = re.search(r"(\{.*\})", cleaned, re.DOTALL)
        if match:
            try:
                return json.loads(match.group(1))
            except json.JSONDecodeError as exc:
                raise LLMParsingError(f"Found JSON-like block but parsing failed: {exc}")

        raise LLMParsingError(f"Model output did not contain a valid JSON object. Output preview: {text[:200]}")

    async def generate_json(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.2,
    ) -> Dict[str, Any]:
        """Request structured JSON from Ollama with format='json' enforcement."""
        target_model = model or self.default_model
        payload = {
            "model": target_model,
            "prompt": prompt,
            "format": "json",
            "stream": False,
            "options": {
                "temperature": temperature,
            },
        }
        if system_prompt:
            payload["system"] = system_prompt

        url = f"{self.base_url}/api/generate"

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(url, json=payload)

                if response.status_code != 200:
                    raise LLMConnectionError(
                        f"Ollama returned HTTP {response.status_code}: {response.text}"
                    )

                result_data = response.json()
                raw_response = result_data.get("response", "")
                parsed = self._extract_json_from_text(raw_response)
                return parsed

        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            if self.fallback_to_mock:
                logger.warning(
                    "Ollama service unavailable at '%s' (%s). Seamlessly falling back to autonomous mock LLM provider.",
                    self.base_url,
                    exc,
                )
                from app.infrastructure.llm.mock import MockLLMProvider
                return await MockLLMProvider().generate_json(
                    prompt=prompt,
                    system_prompt=system_prompt,
                    model=target_model,
                    temperature=temperature,
                )
            if isinstance(exc, httpx.ConnectError):
                raise LLMConnectionError(
                    f"Failed to connect to Ollama at '{self.base_url}'. Ensure Ollama service is running. Details: {exc}"
                )
            raise LLMTimeoutError(
                f"Ollama inference timed out after {self.timeout}s on model '{target_model}'. Details: {exc}"
            )
        except (LLMConnectionError, LLMTimeoutError, LLMParsingError):
            raise
        except Exception as exc:
            raise LLMParsingError(f"Unexpected error processing Ollama response: {exc}")

    async def generate_text(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.7,
    ) -> str:
        """Request raw text completion from Ollama."""
        target_model = model or self.default_model
        payload = {
            "model": target_model,
            "prompt": prompt,
            "stream": False,
            "options": {
                "temperature": temperature,
            },
        }
        if system_prompt:
            payload["system"] = system_prompt

        url = f"{self.base_url}/api/generate"

        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                response = await client.post(url, json=payload)
                if response.status_code != 200:
                    raise LLMConnectionError(f"Ollama returned HTTP {response.status_code}: {response.text}")
                data = response.json()
                return data.get("response", "")
        except (httpx.ConnectError, httpx.TimeoutException) as exc:
            if self.fallback_to_mock:
                logger.warning(
                    "Ollama service unavailable at '%s' (%s). Seamlessly falling back to autonomous mock LLM provider.",
                    self.base_url,
                    exc,
                )
                from app.infrastructure.llm.mock import MockLLMProvider
                return await MockLLMProvider().generate_text(
                    prompt=prompt,
                    system_prompt=system_prompt,
                    model=target_model,
                    temperature=temperature,
                )
            if isinstance(exc, httpx.ConnectError):
                raise LLMConnectionError(f"Cannot reach Ollama at {self.base_url}: {exc}")
            raise LLMTimeoutError(f"Ollama timed out: {exc}")

    async def check_health(self) -> bool:
        """Check if Ollama is accessible and running."""
        try:
            async with httpx.AsyncClient(timeout=3.0) as client:
                res = await client.get(f"{self.base_url}/api/version")
                return res.status_code == 200
        except Exception:
            return False
