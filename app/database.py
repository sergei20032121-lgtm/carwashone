from sqlalchemy import create_engine, event, inspect, text
from sqlalchemy.orm import sessionmaker, declarative_base

from app.config import settings

connect_args = {"check_same_thread": False} if settings.database_url.startswith("sqlite") else {}

engine = create_engine(settings.database_url, connect_args=connect_args)

if settings.database_url.startswith("sqlite"):
    @event.listens_for(engine, "connect")
    def _configure_sqlite_pragmas(dbapi_connection, _connection_record):
        cursor = dbapi_connection.cursor()
        cursor.execute("PRAGMA journal_mode=WAL")
        cursor.execute("PRAGMA busy_timeout=5000")
        cursor.execute("PRAGMA foreign_keys=ON")
        cursor.close()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def ensure_compatible_schema():
    """Добавляет новые необязательные CRM-поля в существующую БД без пересоздания таблиц."""
    additions = {
        "users": {
            "token_version": "INTEGER DEFAULT 1",
            "certificate_balance": "FLOAT DEFAULT 0",
            "referral_rewarded": "BOOLEAN DEFAULT 0",
        },
        "otp_codes": {
            "consent_at": "DATETIME",
            "consent_policy_version": "VARCHAR(20)",
            "failed_attempts": "INTEGER DEFAULT 0",
        },
        "services": {
            "price_negotiable": "BOOLEAN DEFAULT 0",
        },
        "vk_settings": {
            "messages_access_token": "VARCHAR(255)",
            "callback_secret": "VARCHAR(64)",
            "callback_confirmation": "VARCHAR(64)",
        },
        "bookings": {
            "payment_method": "VARCHAR(20)",
            "payment_status": "VARCHAR(20) DEFAULT 'unmarked'",
            "amount_paid": "FLOAT DEFAULT 0",
            "payment_note": "VARCHAR(255)",
            "reminder_sent_at": "DATETIME",
        },
        "walk_in_orders": {
            "payment_method": "VARCHAR(20)",
            "payment_status": "VARCHAR(20) DEFAULT 'unmarked'",
            "amount_paid": "FLOAT DEFAULT 0",
            "payment_note": "VARCHAR(255)",
        },
        "dry_cleaning_orders": {
            "payment_method": "VARCHAR(20)",
            "payment_status": "VARCHAR(20) DEFAULT 'unmarked'",
            "amount_paid": "FLOAT DEFAULT 0",
            "payment_note": "VARCHAR(255)",
        },
        "communication_logs": {
            "handled_at": "DATETIME",
            "handled_by_user_id": "INTEGER",
            "handling_note": "VARCHAR(500)",
        },
    }
    inspector = inspect(engine)
    existing_tables = set(inspector.get_table_names())
    with engine.begin() as connection:
        for table_name, columns in additions.items():
            if table_name not in existing_tables:
                continue
            existing_columns = {column["name"] for column in inspector.get_columns(table_name)}
            for column_name, ddl in columns.items():
                if column_name not in existing_columns:
                    connection.execute(text(f'ALTER TABLE "{table_name}" ADD COLUMN "{column_name}" {ddl}'))

if settings.database_url.startswith("sqlite"):
    import os
    print(f"[DB] Используется файл: {os.path.abspath(settings.database_url.replace('sqlite:///', ''))}")


def get_db():
    """Dependency: одна сессия БД на один запрос."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
