from datetime import date, datetime
import secrets
import string
from zoneinfo import ZoneInfo

from app.config import settings


def generate_code(length: int = 8) -> str:
    """Криптостойкий короткий случайный код из букв и цифр (для реферальных ссылок, сертификатов)."""
    alphabet = string.ascii_uppercase + string.digits
    return "".join(secrets.choice(alphabet) for _ in range(length))


def business_now() -> datetime:
    """Текущее локальное время бизнеса (naive datetime в часовом поясе BUSINESS_TIMEZONE)."""
    return datetime.now(ZoneInfo(settings.business_timezone)).replace(tzinfo=None)


def business_today() -> date:
    """Текущая календарная дата в часовом поясе бизнеса."""
    return business_now().date()


_FORMULA_PREFIXES = ("=", "+", "-", "@", "\t", "\r")


def sanitize_spreadsheet_cell(value):
    """Защита от CSV/Excel Formula Injection при экспорте таблиц."""
    if isinstance(value, str) and value and value[0] in _FORMULA_PREFIXES:
        return "'" + value
    return value
