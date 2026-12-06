from collections import defaultdict
from datetime import datetime, timedelta
import hmac
import ipaddress
import time

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User, UserRole, OTPCode, LoginAttempt
from app.schemas import OTPRequest, OTPVerify, StaffLogin, SetPassword, Token, UserOut, normalize_phone
from app.security import generate_otp_code, create_access_token, verify_password, hash_password
from app.sms import SMSDeliveryError, send_sms
from app.dependencies import get_current_user
from app.config import settings

router = APIRouter(prefix="/auth", tags=["Авторизация"])

OTP_TTL_MINUTES = 5
OTP_RESEND_SECONDS = 60
OTP_MAX_REQUESTS_PER_15_MIN = 5
OTP_MAX_VERIFY_ATTEMPTS = 5
IP_OTP_WINDOW_SECONDS = 900
IP_OTP_MAX_REQUESTS = 15

_ip_otp_hits: dict[str, list[float]] = defaultdict(list)


_TRUSTED_PROXY_NETS = (
    ipaddress.ip_network("127.0.0.0/8"),
    ipaddress.ip_network("10.0.0.0/8"),
    ipaddress.ip_network("172.16.0.0/12"),
    ipaddress.ip_network("192.168.0.0/16"),
    ipaddress.ip_network("::1/128"),
    ipaddress.ip_network("fc00::/7"),
)


def _is_trusted_proxy(host: str) -> bool:
    if not host:
        return False
    try:
        ip = ipaddress.ip_address(host)
        return any(ip in net for net in _TRUSTED_PROXY_NETS)
    except ValueError:
        return False


def _client_ip(request: Request) -> str:
    peer = request.client.host if request.client else ""
    if _is_trusted_proxy(peer):
        parts = [p.strip() for p in request.headers.get("x-forwarded-for", "").split(",") if p.strip()]
        if parts:
            return parts[-1]
    return peer or "unknown"


def _check_ip_rate_limit(bucket_key: str, limit: int = IP_OTP_MAX_REQUESTS) -> None:
    now_ts = time.monotonic()
    hits = [ts for ts in _ip_otp_hits[bucket_key] if now_ts - ts < IP_OTP_WINDOW_SECONDS]
    if len(hits) >= limit:
        _ip_otp_hits[bucket_key] = hits
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Слишком много запросов с вашего адреса. Попробуйте через 15 минут.",
        )
    hits.append(now_ts)
    _ip_otp_hits[bucket_key] = hits


@router.post("/otp/request", summary="Запросить смс-код для входа/записи по телефону")
def request_otp(data: OTPRequest, request: Request, db: Session = Depends(get_db)):
    _check_ip_rate_limit(f"otp_req:{_client_ip(request)}", IP_OTP_MAX_REQUESTS)
    now = datetime.utcnow()
    recent = (
        db.query(OTPCode)
        .filter(
            OTPCode.phone == data.phone,
            OTPCode.created_at >= now - timedelta(minutes=15),
        )
        .order_by(OTPCode.created_at.desc())
        .all()
    )
    if recent and (now - recent[0].created_at).total_seconds() < OTP_RESEND_SECONDS:
        wait_for = OTP_RESEND_SECONDS - int((now - recent[0].created_at).total_seconds())
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            f"Новый код можно запросить через {wait_for} сек.",
        )
    if len(recent) >= OTP_MAX_REQUESTS_PER_15_MIN:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Слишком много запросов кода. Попробуйте через 15 минут.",
        )

    code = generate_otp_code()
    otp = OTPCode(
        phone=data.phone,
        code=code,
        expires_at=now + timedelta(minutes=OTP_TTL_MINUTES),
        consent_at=now,
        consent_policy_version=data.policy_version,
    )
    try:
        send_sms(data.phone, code)
        db.add(otp)
        db.commit()
    except SMSDeliveryError as exc:
        db.rollback()
        raise HTTPException(
            status.HTTP_502_BAD_GATEWAY,
            "Не удалось отправить SMS. Попробуйте ещё раз через минуту.",
        ) from exc
    response_data = {"detail": "Код отправлен", "ttl_minutes": OTP_TTL_MINUTES}
    if settings.test_mode and (
        settings.sms_delivery_mode.strip().lower() == "console"
        or not settings.sms_provider_api_key
    ):
        response_data["dev_code"] = code
    return response_data


@router.post("/otp/verify", response_model=Token, summary="Подтвердить код и войти/зарегистрироваться")
def verify_otp(data: OTPVerify, request: Request, db: Session = Depends(get_db)):
    _check_ip_rate_limit(f"otp_verify:{_client_ip(request)}", 30)
    otp = (
        db.query(OTPCode)
        .filter(OTPCode.phone == data.phone, OTPCode.is_used == False)  # noqa: E712
        .order_by(OTPCode.id.desc())
        .first()
    )
    if not otp:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Неверный или истёкший код")
    if otp.expires_at < datetime.utcnow():
        otp.is_used = True
        db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Код истёк, запросите новый")
    if (otp.failed_attempts or 0) >= OTP_MAX_VERIFY_ATTEMPTS:
        otp.is_used = True
        db.commit()
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Превышено число попыток. Запросите новый код.",
        )
    if not hmac.compare_digest(otp.code, data.code.strip()):
        otp.failed_attempts = (otp.failed_attempts or 0) + 1
        if otp.failed_attempts >= OTP_MAX_VERIFY_ATTEMPTS:
            otp.is_used = True
            db.commit()
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS,
                "Превышено число попыток. Запросите новый код.",
            )
        db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Неверный код")

    otp.is_used = True

    user = db.query(User).filter(User.phone == data.phone).first()
    if not user:
        user = User(phone=data.phone, full_name=data.full_name, role=UserRole.CLIENT)
        db.add(user)
        db.flush()

        if data.referral_code:
            referrer = db.query(User).filter(User.referral_code == data.referral_code.strip().upper()).first()
            if referrer and referrer.id != user.id:
                user.referred_by_user_id = referrer.id
    db.commit()
    db.refresh(user)

    token = create_access_token(subject=str(user.id), role=user.role.value, token_version=user.token_version or 1)
    return Token(access_token=token, role=user.role)


LOGIN_MAX_ATTEMPTS_PER_15_MIN = 5


@router.post("/login", response_model=Token, summary="Вход по логину+паролю (клиент, сотрудник или админ)")
def login(data: StaffLogin, request: Request, db: Session = Depends(get_db)):
    login_raw = data.login.strip()
    login_key = f"{_client_ip(request)}:{login_raw.lower()}"
    since = datetime.utcnow() - timedelta(minutes=15)
    recent_failures = db.query(LoginAttempt).filter(
        LoginAttempt.login == login_key,
        LoginAttempt.created_at >= since,
    ).count()
    if recent_failures >= LOGIN_MAX_ATTEMPTS_PER_15_MIN:
        raise HTTPException(
            status.HTTP_429_TOO_MANY_REQUESTS,
            "Слишком много неудачных попыток входа. Попробуйте через 15 минут.",
        )

    phone_candidate = None
    try:
        phone_candidate = normalize_phone(login_raw)
    except ValueError:
        phone_candidate = None

    q = db.query(User).filter(
        (func.lower(User.username) == login_raw.lower())
        | (User.phone == (phone_candidate or login_raw))
    )
    user = q.first()
    if not user or not user.is_active or not user.password_hash or not verify_password(data.password, user.password_hash):
        db.add(LoginAttempt(login=login_key))
        db.commit()
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Неверный логин или пароль")

    token = create_access_token(subject=str(user.id), role=user.role.value, token_version=user.token_version or 1)
    return Token(access_token=token, role=user.role)


# Старый путь оставлен как алиас, чтобы не ломать то, что уже успело на него сослаться
@router.post("/staff/login", response_model=Token, include_in_schema=False)
def staff_login_alias(data: StaffLogin, request: Request, db: Session = Depends(get_db)):
    return login(data, request, db)


@router.post("/logout", summary="Выйти и отозвать текущие токены пользователя")
def logout(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user.token_version = (user.token_version or 1) + 1
    db.commit()
    return {"detail": "Выход выполнен"}


@router.post("/set-password", response_model=UserOut, summary="Задать логин+пароль (доп. способ входа для клиента)")
def set_password(data: SetPassword, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    username = data.username.strip()
    existing = db.query(User).filter(func.lower(User.username) == username.lower(), User.id != user.id).first()
    if existing:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Такой логин уже занят")
    user.username = username
    user.password_hash = hash_password(data.password)
    db.commit()
    db.refresh(user)
    return user


@router.get("/me", response_model=UserOut, summary="Текущий пользователь")
def me(user: User = Depends(get_current_user)):
    return user
