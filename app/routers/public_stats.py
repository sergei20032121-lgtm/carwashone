"""
Публичные "живые" данные для витрины сайта — специально НЕ выдуманные,
только реальная активность из базы (анонимизированная). Никакой имитации
фейковой социальной активности — это было бы обманом.
"""
from collections import defaultdict
from datetime import datetime, timedelta, date, time as dtime
import time as _clock
from typing import List

from fastapi import APIRouter, Depends
import httpx
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import WalkInOrder, Booking, BookingStatus
from app.schemas import RecentActivityItem, BusyHoursOut, CurrentLoadOut
from app.utils import business_now, business_today

router = APIRouter(prefix="/public", tags=["Публичная витрина"])


def _anonymize(name: str) -> str:
    """'Иван Петров' -> 'Иван П.'; скрывает номера телефонов и неполные данные."""
    cleaned = (name or "").strip()
    if not cleaned:
        return "Клиент"
    if sum(ch.isdigit() for ch in cleaned) >= 5:
        return "Клиент"
    parts = [p for p in cleaned.split() if not any(ch.isdigit() for ch in p)]
    if not parts:
        return "Клиент"
    if len(parts) >= 2 and len(parts[1]) >= 1:
        return f"{parts[0]} {parts[1][0]}."
    return parts[0]


@router.get("/recent-activity", response_model=List[RecentActivityItem], summary="Реальная недавняя активность (анонимно)")
def recent_activity(db: Session = Depends(get_db)):
    since = datetime.utcnow() - timedelta(hours=6)
    items = []

    walk_ins = (
        db.query(WalkInOrder)
        .filter(WalkInOrder.created_at >= since)
        .order_by(WalkInOrder.created_at.desc())
        .limit(5)
        .all()
    )
    for o in walk_ins:
        items.append({
            "name": _anonymize(o.contact_name),
            "service_label": o.service_name_raw,
            "when": o.created_at,
        })

    bookings = (
        db.query(Booking)
        .filter(Booking.created_at >= since, Booking.status != BookingStatus.CANCELLED)
        .order_by(Booking.created_at.desc())
        .limit(5)
        .all()
    )
    for b in bookings:
        client_name = b.client.full_name if b.client else None
        items.append({
            "name": _anonymize(client_name),
            "service_label": b.service.name if b.service else "Мойка",
            "when": b.created_at,
        })

    items.sort(key=lambda i: i["when"], reverse=True)
    return items[:6]


@router.get("/busy-hours", response_model=BusyHoursOut, summary="Загруженность по часам за последние 30 дней (реальная статистика)")
def busy_hours(db: Session = Depends(get_db)):
    since = business_today() - timedelta(days=30)
    counts = defaultdict(int)

    for o in db.query(WalkInOrder).filter(WalkInOrder.order_date >= since).all():
        if o.time_note and ":" in o.time_note:
            try:
                hour = int(o.time_note.split(":")[0])
                counts[hour] += 1
            except ValueError:
                continue

    for b in db.query(Booking).filter(
        func.date(Booking.scheduled_at) >= since, Booking.status != BookingStatus.CANCELLED
    ).all():
        counts[b.scheduled_at.hour] += 1

    max_count = max(counts.values()) if counts else 1
    hours = list(range(9, 21))
    load = [
        {"hour": h, "load_pct": round((counts.get(h, 0) / max_count) * 100) if max_count else 0}
        for h in hours
    ]
    has_data = bool(counts)
    return {"hours": load, "has_data": has_data}


@router.get("/current-load", response_model=CurrentLoadOut, summary="Насколько загружено прямо сейчас (по количеству броней рядом с текущим временем)")
def current_load(db: Session = Depends(get_db)):
    now = business_now()
    window_start = now - timedelta(minutes=45)
    window_end = now + timedelta(minutes=45)

    active = (
        db.query(Booking)
        .filter(
            Booking.scheduled_at >= window_start,
            Booking.scheduled_at <= window_end,
            Booking.status.in_([BookingStatus.PENDING, BookingStatus.CONFIRMED, BookingStatus.IN_PROGRESS]),
        )
        .count()
    )

    # предполагаем условно 3 одновременных бокса — просто ориентир для цвета индикатора
    capacity = 3
    if active == 0:
        level = "low"
    elif active < capacity:
        level = "medium"
    else:
        level = "high"

    return {"active_count": active, "capacity": capacity, "level": level}


_weather_cache: dict = {"expires_at": 0.0, "payload": None}


def _describe_wmo(code: int, temp_c: int | None) -> tuple[str, str]:
    if code in (71, 73, 75, 77, 85, 86):
        return "Снег", "snow"
    if code in (51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 99):
        return "Осадки", "rain"
    if temp_c is not None and temp_c <= -12:
        return "Мороз", "frost"
    if code in (0, 1):
        return "Ясно", "sun"
    return "Облачно", "cloud"


def _seasonal_weather_fallback(now: datetime) -> dict:
    month = now.month
    if month in (12, 1, 2):
        return {"temp_c": -13, "condition": "Зимняя дорога", "icon": "frost", "dry_days_ahead": 1, "precip_now": 0.0}
    if month in (3, 4, 10, 11):
        return {"temp_c": 1, "condition": "Слякоть и реагенты", "icon": "cloud", "dry_days_ahead": 1, "precip_now": 0.2}
    return {"temp_c": 19, "condition": "Переменная облачность", "icon": "sun", "dry_days_ahead": 2, "precip_now": 0.0}


def _get_perm_weather_snapshot(now: datetime) -> tuple[dict, str]:
    mono_now = _clock.monotonic()
    cached = _weather_cache.get("payload")
    if cached and mono_now < float(_weather_cache.get("expires_at", 0.0)):
        return cached, cached.get("source", "seasonal")

    url = (
        "https://api.open-meteo.com/v1/forecast"
        "?latitude=58.006&longitude=55.948"
        "&current=temperature_2m,weather_code,precipitation"
        "&daily=weather_code,precipitation_probability_max,temperature_2m_max,temperature_2m_min"
        "&forecast_days=3&timezone=Asia%2FYekaterinburg"
    )
    try:
        resp = httpx.get(url, timeout=2.5)
        resp.raise_for_status()
        raw = resp.json()
        cur = raw.get("current") or {}
        daily = raw.get("daily") or {}
        temp_raw = cur.get("temperature_2m")
        temp_c = int(round(float(temp_raw))) if temp_raw is not None else None
        wmo = int(cur.get("weather_code") or 0)
        precip_now = float(cur.get("precipitation") or 0.0)
        probs = daily.get("precipitation_probability_max") or []
        dry_days = sum(1 for p in probs[:3] if p is not None and float(p) < 35)
        cond, icon = _describe_wmo(wmo, temp_c)
        snap = {
            "temp_c": temp_c,
            "condition": cond,
            "icon": icon,
            "dry_days_ahead": dry_days,
            "precip_now": precip_now,
            "source": "open-meteo",
        }
        _weather_cache["payload"] = snap
        _weather_cache["expires_at"] = mono_now + 1800.0
        return snap, "open-meteo"
    except Exception:
        snap = _seasonal_weather_fallback(now)
        snap["source"] = "seasonal"
        _weather_cache["payload"] = snap
        _weather_cache["expires_at"] = mono_now + 300.0
        return snap, "seasonal"


@router.get("/weather", summary="Индекс чистоты Закамска и погодный совет мойщика")
def perm_weather_index():
    now = business_now()
    hour = now.hour
    box_open = 9 <= hour < 22
    is_night = hour >= 20 or hour < 7
    if box_open:
        rem = (22 * 60) - (hour * 60 + now.minute)
        rem_h, rem_m = divmod(max(0, rem), 60)
        span = f"{rem_h} ч {rem_m:02d} мин" if rem_h else f"{rem_m} мин"
        hours_label = f"Боксы открыты · ещё {span} до 22:00"
    else:
        hours_label = "Боксы отдыхают · откроемся в 09:00, можно занять утро"

    snap, source = _get_perm_weather_snapshot(now)
    temp_c = snap.get("temp_c")
    icon = snap.get("icon", "cloud")
    dry_days = int(snap.get("dry_days_ahead", 1))
    precip_now = float(snap.get("precip_now", 0.0))

    if icon == "frost" or (temp_c is not None and temp_c <= -12):
        clean_index = 8
        verdict_title = "Мороз — продуваем замки"
        advice = "Моем кузов, а после — бесплатно продуем замки и уплотнители, чтобы утром двери открылись легко."
        rec_term = "комплексная"
        rec_cta = "Комплекс + продувка →"
    elif icon == "rain" or precip_now > 0.3 or (temp_c is not None and -4 <= temp_c <= 4 and dry_days == 0):
        clean_index = 3 if precip_now > 0.3 else 4
        verdict_title = "На дорогах соль и слякоть"
        advice = "Погода сырая — не переплачивай за долгую сушку, лучше сбей реагенты с арок и порогов быстрым обливом или бесконтактом."
        rec_term = "облив"
        rec_cta = "Быстрый облив 250 ₽ →"
    elif dry_days >= 2 and icon in ("sun", "cloud"):
        clean_index = 9 if dry_days == 3 else 8
        verdict_title = "Идеальное окно для блеска"
        advice = f"В Закамске впереди {dry_days} сухих дня — самое время на полный комплекс с жидким воском, машина продержится чистой надолго."
        rec_term = "комплексная"
        rec_cta = "Записаться на комплекс →"
    else:
        clean_index = 6
        verdict_title = "Удачный день освежить кузов"
        advice = "Спокойная погода без ливней: бесконтактная пена + воск быстро вернут глубину цвета и уберут дорожную пыль."
        rec_term = "бесконтактная"
        rec_cta = "Выбрать бесконтактную →"

    return {
        "city": "Пермь · Закамск",
        "temp_c": temp_c,
        "condition": snap.get("condition", "Облачно"),
        "icon": icon,
        "dry_days_ahead": dry_days,
        "clean_index": clean_index,
        "verdict_title": verdict_title,
        "advice": advice,
        "recommended_term": rec_term,
        "recommended_cta": rec_cta,
        "box_open": box_open,
        "is_night": is_night,
        "hours_label": hours_label,
        "source": source,
    }
