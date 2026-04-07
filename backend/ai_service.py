import os
import json
import anthropic

CLAUDE_API_KEY = os.getenv("CLAUDE_API_KEY")
GEMINI_API_KEY = os.getenv("GEMINI_API_KEY")
# auto | claude | gemini
AI_PROVIDER = os.getenv("AI_PROVIDER", "auto").strip().lower()
CLAUDE_MODEL = os.getenv("CLAUDE_MODEL", "claude-sonnet-4-5")
GEMINI_MODEL = os.getenv("GEMINI_MODEL", "gemini-1.5-flash")


def _analysis_prompt(text: str) -> str:
    return f"""You are an expert AI system for a Banking Document Management System.
Analyze the following document text which was extracted via OCR. It may contain errors, and could be in Thai, English, or Lao.

IMPORTANT: You must write the summary AND classification in the SAME LANGUAGE as the original document text.

1. Classify the document into a concise category (e.g. "KYC Form", "ID Card", "Loan Agreement", "Invoice", "Bank Statement", "Internal Memo").
2. Write a concise summary of the key points in the document.
3. EXTRACT structured data if applicable (e.g. Invoice Number, Receipt ID, Total Amount, Date, Customer Name, ID Number). Extract ONLY the most important 3-5 fields.

Return ONLY a valid JSON object with exactly these three keys: "document_class", "summary", and "extracted_data" (which should be an object of key-value string pairs). No markdown, no explanation.

Example Format:
{{
  "document_class": "Invoice",
  "summary": "Invoice for IT Services.",
  "extracted_data": {{
    "Invoice Number": "INV-2023-001",
    "Total Amount": "15,000 THB",
    "Date": "12-Oct-2023"
  }}
}}

Document Text:
---
{text[:15000]}
---"""


def _resolve_provider() -> str:
    if AI_PROVIDER == "claude":
        return "claude" if CLAUDE_API_KEY else "none"
    if AI_PROVIDER == "gemini":
        return "gemini" if GEMINI_API_KEY else "none"
    if CLAUDE_API_KEY:
        return "claude"
    if GEMINI_API_KEY:
        return "gemini"
    return "none"


def ai_provider_label() -> str:
    return {
        "claude": "Claude (Anthropic)",
        "gemini": "Gemini (Google)",
        "none": "AI (disabled — no API keys)",
    }.get(_resolve_provider(), "AI")


def analyze_document_text(text: str) -> dict:
    """
    Classify and summarize OCR text using Claude or Gemini based on AI_PROVIDER / available keys.
    """
    provider = _resolve_provider()
    if provider == "none":
        return {
            "document_class": "Unknown (No API Key)",
            "summary": "AI analysis disabled: set CLAUDE_API_KEY and/or GEMINI_API_KEY (see AI_PROVIDER).",
        }

    if len(text.strip()) < 10:
        return {
            "document_class": "Unclassified (Too short)",
            "summary": "Document contains insufficient text for AI analysis.",
        }

    prompt = _analysis_prompt(text)
    if provider == "claude":
        return _analyze_with_claude(prompt)
    return _analyze_with_gemini(prompt)


def _parse_json_response(response_text: str) -> dict:
    response_text = response_text.strip()
    if response_text.startswith("```"):
        response_text = response_text.split("```")[1]
        if response_text.startswith("json"):
            response_text = response_text[4:]
        response_text = response_text.strip()
    result = json.loads(response_text)
    return {
        "document_class": result.get("document_class", "Unclassified"),
        "summary": result.get("summary", "No summary generated."),
        "extracted_data": result.get("extracted_data", {}),
    }


def _analyze_with_claude(prompt: str) -> dict:
    try:
        client = anthropic.Anthropic(api_key=CLAUDE_API_KEY)
        message = client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=1024,
            messages=[{"role": "user", "content": prompt}],
        )
        response_text = message.content[0].text.strip()
        return _parse_json_response(response_text)
    except json.JSONDecodeError as e:
        print(f"Claude JSON Parse Error: {e}")
        return {
            "document_class": "Unclassified",
            "summary": "AI analysis completed but response could not be parsed.",
        }
    except Exception as e:
        print(f"Claude API Error: {e}")
        return {
            "document_class": "AI Error",
            "summary": f"Failed to analyze document: {str(e)}",
        }


def _analyze_with_gemini(prompt: str) -> dict:
    try:
        import google.generativeai as genai

        genai.configure(api_key=GEMINI_API_KEY)
        model = genai.GenerativeModel(GEMINI_MODEL)
        response = model.generate_content(prompt)
        response_text = (response.text or "").strip()
        if not response_text:
            return {
                "document_class": "AI Error",
                "summary": "Gemini returned an empty response.",
            }
        return _parse_json_response(response_text)
    except json.JSONDecodeError as e:
        print(f"Gemini JSON Parse Error: {e}")
        return {
            "document_class": "Unclassified",
            "summary": "AI analysis completed but response could not be parsed.",
        }
    except Exception as e:
        print(f"Gemini API Error: {e}")
        return {
            "document_class": "AI Error",
            "summary": f"Failed to analyze document: {str(e)}",
        }
