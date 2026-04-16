"""DashScope OpenAI 兼容接口客户端。"""

from __future__ import annotations

import json
from typing import Any

import httpx

from app.config import get_settings


async def chat_completion(
    messages: list[dict[str, str]],
    model: str | None = None,
    temperature: float = 0.2,
    response_format_json: bool = False,
) -> str:
    """调用聊天补全，返回 assistant 文本内容。"""
    s = get_settings()
    if not s.dashscope_api_key:
        raise ValueError("未配置 DASHSCOPE_API_KEY")
    m = model or s.generation_model
    url = f"{s.dashscope_base_url.rstrip('/')}/chat/completions"
    body: dict[str, Any] = {
        "model": m,
        "messages": messages,
        "temperature": temperature,
    }
    if response_format_json:
        body["response_format"] = {"type": "json_object"}
    async with httpx.AsyncClient(timeout=120.0) as client:
        r = await client.post(
            url,
            headers={
                "Authorization": f"Bearer {s.dashscope_api_key}",
                "Content-Type": "application/json",
            },
            json=body,
        )
        if r.status_code >= 400:
            detail = r.text[:800]
            try:
                payload = r.json()
                err = payload.get("error") if isinstance(payload, dict) else None
                if isinstance(err, dict) and err.get("message"):
                    detail = str(err.get("message"))
                    if err.get("code"):
                        detail = f"{detail} (code={err.get('code')})"
            except Exception:
                pass
            raise RuntimeError(f"DashScope HTTP {r.status_code}: {detail}") from None
        data = r.json()
    try:
        return data["choices"][0]["message"]["content"]
    except (KeyError, IndexError) as e:
        raise RuntimeError(f"LLM 响应异常: {data}") from e


def parse_json_array_or_object(text: str) -> Any:
    """从模型输出中提取 JSON（数组或对象）。"""
    text = text.strip()
    if text.startswith("```"):
        lines = text.split("\n")
        if lines[0].startswith("```"):
            lines = lines[1:]
        if lines and lines[-1].strip() == "```":
            lines = lines[:-1]
        text = "\n".join(lines).strip()
    return json.loads(text)
