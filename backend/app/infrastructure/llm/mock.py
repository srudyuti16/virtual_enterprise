from typing import Any, Dict, Optional
from app.infrastructure.llm.base import LLMProviderInterface


class MockLLMProvider(LLMProviderInterface):
    """Mock LLM provider returning realistic or custom mocked responses for testing."""

    def __init__(self, canned_response: Optional[Dict[str, Any]] = None):
        self.canned_response = canned_response
        self.call_history = []

    async def generate_json(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.2,
    ) -> Dict[str, Any]:
        self.call_history.append({
            "prompt": prompt,
            "system_prompt": system_prompt,
            "model": model,
            "temperature": temperature,
        })

        if self.canned_response is not None:
            return self.canned_response

        # Realistic default business blueprint
        return {
            "industry": "Artificial Intelligence / Enterprise Software",
            "business_model": "B2B SaaS with Usage-Based API Tiers",
            "target_audience": [
                "Enterprise Chief Technology Officers",
                "Heads of AI and Machine Learning Engineering",
                "Operations and Business Transformation Executives",
            ],
            "strategic_objectives": [
                "Achieve initial product-market fit with 10 high-value enterprise design partners",
                "Establish deterministic multi-agent orchestration runtime with sub-second latency",
                "Surpass $100K in Annual Recurring Revenue within the first 12 months",
            ],
            "executive_summary": (
                "An autonomous enterprise management platform that empowers human founders "
                "to direct and orchestrate virtual departments staffed by specialized AI agents."
            ),
            "required_departments": [
                {
                    "code": "CORE_ENG",
                    "name": "Core Platform & Infrastructure",
                    "rationale": "Build and maintain the deterministic agent runtime, APIs, and real-time streaming.",
                    "suggested_roles": [
                        "Principal Systems Architect",
                        "Agent Runtime Specialist",
                        "Security & Sandbox Engineer",
                    ],
                    "priority": "CRITICAL",
                    "key_responsibilities": [
                        "Develop stateful LangGraph workflows",
                        "Ensure sandbox container isolation",
                        "Maintain PostgreSQL checkpoint database",
                    ],
                },
                {
                    "code": "PROD_DESIGN",
                    "name": "Product Architecture & Experience",
                    "rationale": "Translate founder strategic intent into structured workflows and visual canvas interfaces.",
                    "suggested_roles": [
                        "VP of Product Experience",
                        "Interaction & Canvas Designer",
                    ],
                    "priority": "HIGH",
                    "key_responsibilities": [
                        "Design CEO command interfaces",
                        "Create 2D office simulation layouts",
                        "Define human-in-the-loop approval gates",
                    ],
                },
                {
                    "code": "GO_TO_MARKET",
                    "name": "Market Acquisition & Strategic Partnerships",
                    "rationale": "Identify high-leverage enterprise customer accounts and articulate value proposition.",
                    "suggested_roles": [
                        "Strategic Enterprise Partner Lead",
                        "Growth & Content Strategist",
                    ],
                    "priority": "HIGH",
                    "key_responsibilities": [
                        "Acquire enterprise design partners",
                        "Run targeted developer outbound",
                        "Document customer case studies",
                    ],
                },
            ],
            "operational_capabilities": [
                {
                    "name": "Stateful Agent Graph Execution",
                    "description": "Ability to execute long-running cyclical agent graphs with state persistence.",
                    "priority": "CRITICAL",
                    "owning_department_code": "CORE_ENG",
                },
                {
                    "name": "Human-in-the-Loop Governance Gate",
                    "description": "Mechanism to intercept sensitive operations and require founder approval.",
                    "priority": "CRITICAL",
                    "owning_department_code": "CORE_ENG",
                },
                {
                    "name": "Self-Serve Pilot Onboarding",
                    "description": "Streamlined onboarding flow for enterprise design partners.",
                    "priority": "HIGH",
                    "owning_department_code": "GO_TO_MARKET",
                },
            ],
            "dependencies": [
                {
                    "capability_or_department": "GO_TO_MARKET",
                    "depends_on": "CORE_ENG",
                    "reason": "Enterprise sales cannot commence without functional agent runtime security proof.",
                },
                {
                    "capability_or_department": "PROD_DESIGN",
                    "depends_on": "CORE_ENG",
                    "reason": "Canvas UI depends on WebSocket event specifications from the runtime engine.",
                },
            ],
            "assumptions_and_uncertainties": [
                {
                    "type": "ASSUMPTION",
                    "description": "Founders prefer sovereign approval gates over full black-box agent autonomy.",
                    "impact": "HIGH",
                    "mitigation_strategy": "Provide configurable approval thresholds per department.",
                },
                {
                    "type": "UNCERTAINTY",
                    "description": "Local Ollama model latency on complex reasoning tasks under concurrent load.",
                    "impact": "MEDIUM",
                    "mitigation_strategy": "Implement model fallback to hosted inference when local latency spikes.",
                },
            ],
        }

    async def generate_text(
        self,
        prompt: str,
        system_prompt: Optional[str] = None,
        model: Optional[str] = None,
        temperature: float = 0.7,
    ) -> str:
        return "Mock text completion response."

    async def check_health(self) -> bool:
        return True
