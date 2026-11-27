"""
Бонусная карта «Автомойка №1»:
- за каждую ПОЛНУЮ мойку (Service.counts_towards_loyalty=True) на карту
  ставится ананас;
- 6-й ананас — скидка 50% на эту мойку;
- 12-й ананас — эта мойка бесплатная, после чего карта обнуляется и
  начинается новый цикл.

Карта — это просто счётчик User.punch_count (0-11 в рамках текущего цикла).
User.total_full_washes — общее количество полных моек за всё время (для статистики,
не сбрасывается).
"""
from dataclasses import dataclass
from typing import Optional

from sqlalchemy.orm import Session

from app.models import User, Service, PineappleStampLog


@dataclass
class StampResult:
    applied: bool
    stamp_number: int = 0        # позиция на карте (1-12), 0 если не применялось
    discount_pct: int = 0        # 0 / 50 / 100
    punch_count_after: int = 0   # что показывать на карте после этой мойки


def _grant_stamp(
    db: Session,
    user: User,
    booking_id: Optional[int] = None,
    walk_in_order_id: Optional[int] = None,
    with_discount: bool = True,
) -> StampResult:
    stamp_number = (user.punch_count or 0) + 1  # 1..12
    if stamp_number > 12:
        stamp_number = 1
    discount = 0
    if with_discount:
        if stamp_number == 6:
            discount = 50
        elif stamp_number == 12:
            discount = 100

    user.total_full_washes = (user.total_full_washes or 0) + 1
    # Если подарочный/реферальный штамп без списания попал на 6 или 12,
    # цикл всё равно корректно сбрасывается на 12, а при обычной мойке скидка применяется сразу.
    user.punch_count = 0 if stamp_number == 12 else stamp_number

    db.add(PineappleStampLog(
        user_id=user.id,
        booking_id=booking_id,
        walk_in_order_id=walk_in_order_id,
        stamp_number=stamp_number,
        discount_applied_pct=discount,
    ))
    return StampResult(applied=True, stamp_number=stamp_number, discount_pct=discount, punch_count_after=user.punch_count)


def register_wash(
    db: Session,
    user: User,
    service: Service,
    booking_id: Optional[int] = None,
    walk_in_order_id: Optional[int] = None,
) -> StampResult:
    """Начислить ананас, если услуга считается 'полной мойкой'. Возвращает применённую скидку."""
    if not service.counts_towards_loyalty:
        return StampResult(applied=False)

    res = _grant_stamp(db, user, booking_id=booking_id, walk_in_order_id=walk_in_order_id, with_discount=True)

    # Реферальный бонус выдаём один раз — после первой реальной полной мойки приглашённого
    if user.referred_by_user_id and not user.referral_rewarded:
        referrer = db.query(User).filter(User.id == user.referred_by_user_id).first()
        user.referral_rewarded = True
        if referrer and referrer.id != user.id:
            _grant_stamp(db, referrer, with_discount=False)
            _grant_stamp(db, user, with_discount=False)

    return res


def price_with_discount(price: float, discount_pct: int) -> float:
    return round(price * (1 - discount_pct / 100), 2)


def calc_employee_payout(price: float, payout_pct: float) -> float:
    """З/П мастера — процент от итоговой цены услуги (по умолчанию 35% для мойки,
    настраивается per-service через Service.payout_pct)."""
    if not price or not payout_pct:
        return 0.0
    return round(price * (payout_pct / 100), 2)
