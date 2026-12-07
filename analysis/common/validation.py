from typing import Any, Dict, List


def clean_text(value: Any) -> str:
    if value is None:
        return ""
    return str(value).strip()


def clean_string_list(values: Any) -> List[str]:
    if not isinstance(values, list):
        return []
    seen = set()
    result: List[str] = []
    for item in values:
        text = clean_text(item)
        if not text:
            continue
        key = text.lower()
        if key not in seen:
            seen.add(key)
            result.append(text)
    return result


def clamp_score(value: float, low: float = 0.0, high: float = 100.0) -> float:
    return round(max(low, min(high, float(value))), 2)


def validate_rating(value: Any) -> float | None:
    if value is None:
        return None
    try:
        num = float(value)
    except (TypeError, ValueError):
        return None
    if 1.0 <= num <= 5.0:
        return num
    return None


def safe_dict(value: Any) -> Dict[str, Any]:
    return value if isinstance(value, dict) else {}
