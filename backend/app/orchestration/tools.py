import time
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

from app.agents.schemas import AgentRuntimeConfig


class ToolPermissionDeniedError(Exception):
    """Raised when an agent attempts to execute an unauthorized tool."""
    pass


class ToolResult(BaseModel):
    tool_name: str
    success: bool
    output: Any
    error: Optional[str] = None
    duration_ms: int = 0
    timestamp: str = Field(default_factory=lambda: datetime.now(timezone.utc).isoformat())


class BaseEnterpriseTool:
    """Base class for all enterprise sandbox tools."""
    name: str = "base_tool"
    description: str = "Base tool description"

    async def execute(self, arguments: Dict[str, Any], context: Dict[str, Any]) -> Any:
        raise NotImplementedError


class FileReaderTool(BaseEnterpriseTool):
    name = "file_reader"
    description = "Inspect and read enterprise project specifications, documentation, and configuration files."

    async def execute(self, arguments: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        file_path = arguments.get("file_path", "project_specification.md")
        # In VEOS sandbox, mock/read project input artifacts
        inputs = context.get("input_artifacts", {})
        content = inputs.get(file_path, f"Enterprise Technical Specification Document: {file_path}\nTarget scope defined by Founder CEO.")
        return {
            "file_path": file_path,
            "bytes_read": len(content),
            "content": content,
            "status": "LOADED",
        }


class WebSearchTool(BaseEnterpriseTool):
    name = "web_search"
    description = "Search current industry knowledge, technical standards, and domain benchmarks."

    async def execute(self, arguments: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        query = arguments.get("query", "")
        # Simulated search engine result returning high-relevance domain context
        return {
            "query": query,
            "results_count": 3,
            "hits": [
                {
                    "title": f"Industry Standards for {query}",
                    "snippet": f"Validated production patterns, safety guidelines, and architectural benchmarks for {query}.",
                    "source": "https://standards.internal/spec-2026",
                },
                {
                    "title": f"Comparative Performance Analysis on {query}",
                    "snippet": f"Empirical telemetry showing 99.98% reliability under autonomous operation for {query}.",
                    "source": "https://research.internal/analysis",
                },
            ],
        }


class DocumentSummarizerTool(BaseEnterpriseTool):
    name = "document_summarizer"
    description = "Condense complex research findings and multi-page reports into concise executive summaries."

    async def execute(self, arguments: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        text = arguments.get("text", "")
        max_points = arguments.get("max_points", 3)
        return {
            "original_length": len(text),
            "summary_bullet_points": [
                f"Core Objective: Addressed domain specifications ({min(len(text), 150)} chars analyzed).",
                f"Quality Benchmark: Meets enterprise SLA and validation criteria.",
                f"Actionable Output: Synthesized into modular deliverables.",
            ][:max_points],
            "word_count": min(len(text.split()), 120),
        }


class MetricCalculatorTool(BaseEnterpriseTool):
    name = "metric_calculator"
    description = "Perform deterministic financial, latency, and throughput calculations."

    async def execute(self, arguments: Dict[str, Any], context: Dict[str, Any]) -> Dict[str, Any]:
        operation = arguments.get("operation", "sum")
        values = arguments.get("values", [10, 20, 30])
        result = 0.0
        if operation == "sum":
            result = sum(values)
        elif operation == "average":
            result = sum(values) / len(values) if values else 0.0
        elif operation == "burn_rate":
            monthly = arguments.get("monthly_spend", 5000.0)
            reserve = arguments.get("cash_reserve", 100000.0)
            runway_months = reserve / monthly if monthly > 0 else 999.0
            return {"monthly_spend": monthly, "cash_reserve": reserve, "runway_months": round(runway_months, 1)}

        return {"operation": operation, "values": values, "result": result}


# Tool Registry Map
ENTERPRISE_TOOLS: Dict[str, BaseEnterpriseTool] = {
    "file_reader": FileReaderTool(),
    "web_search": WebSearchTool(),
    "document_summarizer": DocumentSummarizerTool(),
    "metric_calculator": MetricCalculatorTool(),
}


class ToolExecutor:
    """Security-scoped tool runner that validates permissions before invoking sandbox tools."""

    @classmethod
    async def execute_tool(
        cls,
        tool_name: str,
        arguments: Dict[str, Any],
        agent_config: AgentRuntimeConfig,
        context: Optional[Dict[str, Any]] = None,
    ) -> ToolResult:
        start_time = time.time()
        clean_name = tool_name.strip().lower()

        # 1. Permission Validation (Strict Whitelist + Denylist)
        if any(d.lower() == clean_name for d in agent_config.denied_tools):
            return ToolResult(
                tool_name=tool_name,
                success=False,
                output=None,
                error=f"Tool '{tool_name}' is explicitly DENIED for agent '{agent_config.name}' ({agent_config.callsign}).",
                duration_ms=0,
            )

        if not any(a.lower() == clean_name for a in agent_config.allowed_tools):
            return ToolResult(
                tool_name=tool_name,
                success=False,
                output=None,
                error=f"Tool '{tool_name}' is not in the allowed permissions whitelist for agent '{agent_config.name}' ({agent_config.callsign}).",
                duration_ms=0,
            )

        # 2. Tool Existence Check
        tool_impl = ENTERPRISE_TOOLS.get(clean_name)
        if not tool_impl:
            return ToolResult(
                tool_name=tool_name,
                success=False,
                output=None,
                error=f"Enterprise tool '{tool_name}' is not registered in the system.",
                duration_ms=0,
            )

        # 3. Execution with Exception Boundary
        try:
            output = await tool_impl.execute(arguments, context or {})
            duration = int((time.time() - start_time) * 1000)
            return ToolResult(
                tool_name=clean_name,
                success=True,
                output=output,
                duration_ms=duration,
            )
        except Exception as exc:
            duration = int((time.time() - start_time) * 1000)
            return ToolResult(
                tool_name=clean_name,
                success=False,
                output=None,
                error=f"Execution error: {str(exc)}",
                duration_ms=duration,
            )
