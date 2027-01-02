import datetime
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlmodel import Session, select

from core.auth import get_current_user
from database import get_session
from models import EmailSettings, User
from services.email_service import build_alert_html, get_email_settings, send_email

router = APIRouter(prefix="/settings", tags=["settings"])

_EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")


class EmailSettingsPayload(BaseModel):
    enabled: bool = False
    provider: str = "resend"  # resend, brevo, sender, smtp
    api_key: Optional[str] = None
    from_email: Optional[str] = None
    from_name: str = "ChatLeads AI Alerts"
    smtp_host: Optional[str] = None
    smtp_port: Optional[int] = 587
    smtp_username: Optional[str] = None
    smtp_password: Optional[str] = None
    smtp_use_tls: bool = True


class TestEmailPayload(BaseModel):
    to_email: str
    settings: Optional[EmailSettingsPayload] = None


class AlertEmailPayload(BaseModel):
    alert_email: Optional[str] = None


def _require_superadmin(user: User):
    if user.role != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Only Super Admins can configure global email sender settings.",
        )


@router.get("/email")
def read_email_settings(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session),
):
    _require_superadmin(current_user)
    s = get_email_settings(db)
    if not s:
        return {
            "enabled": False,
            "provider": "resend",
            "api_key": "",
            "from_email": "",
            "from_name": "ChatLeads AI Alerts",
            "smtp_host": "",
            "smtp_port": 587,
            "smtp_username": "",
            "smtp_password": "",
            "smtp_use_tls": True,
        }
    return {
        "enabled": s.enabled,
        "provider": s.provider,
        "api_key": s.api_key or "",
        "from_email": s.from_email or "",
        "from_name": s.from_name or "ChatLeads AI Alerts",
        "smtp_host": s.smtp_host or "",
        "smtp_port": s.smtp_port or 587,
        "smtp_username": s.smtp_username or "",
        "smtp_password": s.smtp_password or "",
        "smtp_use_tls": s.smtp_use_tls,
    }


@router.put("/email")
def save_email_settings(
    payload: EmailSettingsPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session),
):
    _require_superadmin(current_user)
    if payload.from_email and not _EMAIL_RE.match(payload.from_email.strip()):
        raise HTTPException(status_code=400, detail="Invalid sender (From) email format.")

    s = get_email_settings(db)
    if not s:
        s = EmailSettings(
            enabled=payload.enabled,
            provider=payload.provider.lower().strip(),
            api_key=(payload.api_key or "").strip() or None,
            from_email=(payload.from_email or "").strip() or None,
            from_name=(payload.from_name or "ChatLeads AI Alerts").strip(),
            smtp_host=(payload.smtp_host or "").strip() or None,
            smtp_port=payload.smtp_port or 587,
            smtp_username=(payload.smtp_username or "").strip() or None,
            smtp_password=payload.smtp_password or None,
            smtp_use_tls=payload.smtp_use_tls,
            updated_at=datetime.datetime.utcnow(),
        )
    else:
        s.enabled = payload.enabled
        s.provider = payload.provider.lower().strip()
        s.api_key = (payload.api_key or "").strip() or None
        s.from_email = (payload.from_email or "").strip() or None
        s.from_name = (payload.from_name or "ChatLeads AI Alerts").strip()
        s.smtp_host = (payload.smtp_host or "").strip() or None
        s.smtp_port = payload.smtp_port or 587
        s.smtp_username = (payload.smtp_username or "").strip() or None
        s.smtp_password = payload.smtp_password or None
        s.smtp_use_tls = payload.smtp_use_tls
        s.updated_at = datetime.datetime.utcnow()

    db.add(s)
    db.commit()
    db.refresh(s)
    return {"status": "saved", "provider": s.provider, "enabled": s.enabled}


@router.post("/email/test")
async def test_email_settings(
    payload: TestEmailPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session),
):
    _require_superadmin(current_user)
    to_email = (payload.to_email or "").strip()
    if not _EMAIL_RE.match(to_email):
        raise HTTPException(status_code=400, detail="Please enter a valid recipient test email.")

    override = None
    if payload.settings is not None:
        p = payload.settings
        override = EmailSettings(
            enabled=True,
            provider=p.provider.lower().strip(),
            api_key=(p.api_key or "").strip() or None,
            from_email=(p.from_email or "").strip() or None,
            from_name=(p.from_name or "ChatLeads AI Alerts").strip(),
            smtp_host=(p.smtp_host or "").strip() or None,
            smtp_port=p.smtp_port or 587,
            smtp_username=(p.smtp_username or "").strip() or None,
            smtp_password=p.smtp_password or None,
            smtp_use_tls=p.smtp_use_tls,
        )

    html_body, text_body = build_alert_html(
        company_name=current_user.company_name or "ChatLeads AI",
        session_id="test_device",
        alert_type="test_notification",
        title="Test Fleet Alert Email",
        message="Your custom domain email sender is configured and delivering alerts properly.",
        details={"Triggered By": current_user.email, "Status": "Verified"},
    )
    ok, detail = await send_email(
        to_email=to_email,
        subject="[ChatLeads AI] Test Fleet Alert Configuration",
        html_body=html_body,
        text_body=text_body,
        override_settings=override,
    )
    if not ok:
        raise HTTPException(status_code=400, detail=detail)
    return {"status": "sent", "detail": detail}


@router.get("/alert-email")
def get_my_alert_email(current_user: User = Depends(get_current_user)):
    return {
        "alert_email": current_user.alert_email or "",
        "company_name": current_user.company_name or "",
        "account_email": current_user.email,
    }


@router.put("/alert-email")
def update_my_alert_email(
    payload: AlertEmailPayload,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session),
):
    raw = (payload.alert_email or "").strip()
    if raw and not _EMAIL_RE.match(raw):
        raise HTTPException(status_code=400, detail="Please enter a valid alert receiving email address.")

    user = db.get(User, current_user.id)
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    user.alert_email = raw or None
    db.add(user)
    db.commit()
    db.refresh(user)
    return {"status": "updated", "alert_email": user.alert_email or ""}
