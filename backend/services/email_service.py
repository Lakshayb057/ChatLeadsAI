import asyncio
import datetime
import html
import logging
import smtplib
import time
from email.message import EmailMessage
from typing import Dict, Optional, Tuple

import httpx
from sqlmodel import Session, select

from database import engine
from models import EmailSettings, User, WhatsAppSession

logger = logging.getLogger("email_service")

# Cooldown map: {(session_id, alert_type): last_sent_epoch_seconds}
_ALERT_COOLDOWN_SECONDS = 300
_last_alert_sent: Dict[Tuple[str, str], float] = {}


def get_email_settings(db: Session) -> Optional[EmailSettings]:
    return db.exec(select(EmailSettings)).first()


async def send_email(
    to_email: str,
    subject: str,
    html_body: str,
    text_body: Optional[str] = None,
    override_settings: Optional[EmailSettings] = None,
) -> Tuple[bool, str]:
    """Send an email using the configured third-party provider or SMTP."""
    if not to_email or "@" not in to_email:
        return False, "Invalid recipient email address."

    settings = override_settings
    if settings is None:
        with Session(engine) as db:
            settings = get_email_settings(db)

    if not settings:
        return False, "Email sender settings are not configured."

    if not settings.enabled and override_settings is None:
        return False, "Email alerts are currently disabled."

    from_email = (settings.from_email or "").strip()
    from_name = (settings.from_name or "ChatLeads AI Alerts").strip()
    if not from_email or "@" not in from_email:
        return False, "Sender (From) email address is not configured."

    provider = (settings.provider or "resend").lower().strip()
    text_content = text_body or subject

    try:
        if provider == "resend":
            api_key = (settings.api_key or "").strip()
            if not api_key:
                return False, "Resend API key is missing."
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.resend.com/emails",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                    },
                    json={
                        "from": f"{from_name} <{from_email}>",
                        "to": [to_email],
                        "subject": subject,
                        "html": html_body,
                        "text": text_content,
                    },
                )
            if 200 <= resp.status_code < 300:
                return True, "Email sent via Resend."
            return False, f"Resend error ({resp.status_code}): {resp.text[:300]}"

        elif provider == "brevo":
            api_key = (settings.api_key or "").strip()
            if not api_key:
                return False, "Brevo API key is missing."
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.brevo.com/v3/smtp/email",
                    headers={
                        "api-key": api_key,
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                    },
                    json={
                        "sender": {"name": from_name, "email": from_email},
                        "to": [{"email": to_email}],
                        "subject": subject,
                        "htmlContent": html_body,
                        "textContent": text_content,
                    },
                )
            if 200 <= resp.status_code < 300:
                return True, "Email sent via Brevo."
            return False, f"Brevo error ({resp.status_code}): {resp.text[:300]}"

        elif provider == "sender":
            api_key = (settings.api_key or "").strip()
            if not api_key:
                return False, "Sender.net API token is missing."
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(
                    "https://api.sender.net/v2/message/send",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Content-Type": "application/json",
                        "Accept": "application/json",
                    },
                    json={
                        "from": {"email": from_email, "name": from_name},
                        "to": {"email": to_email},
                        "subject": subject,
                        "html": html_body,
                        "text": text_content,
                    },
                )
            if 200 <= resp.status_code < 300:
                return True, "Email sent via Sender.net."
            return False, f"Sender.net error ({resp.status_code}): {resp.text[:300]}"

        elif provider == "smtp":
            host = (settings.smtp_host or "").strip()
            port = int(settings.smtp_port or 587)
            username = (settings.smtp_username or "").strip()
            password = settings.smtp_password or ""
            use_tls = bool(settings.smtp_use_tls)
            if not host:
                return False, "SMTP host is missing."

            def _send_smtp():
                msg = EmailMessage()
                msg["Subject"] = subject
                msg["From"] = f"{from_name} <{from_email}>"
                msg["To"] = to_email
                msg.set_content(text_content)
                msg.add_alternative(html_body, subtype="html")

                if port == 465:
                    with smtplib.SMTP_SSL(host, port, timeout=20) as server:
                        if username:
                            server.login(username, password)
                        server.send_message(msg)
                else:
                    with smtplib.SMTP(host, port, timeout=20) as server:
                        if use_tls:
                            server.starttls()
                        if username:
                            server.login(username, password)
                        server.send_message(msg)

            await asyncio.to_thread(_send_smtp)
            return True, "Email sent via SMTP."

        else:
            return False, f"Unsupported email provider: {provider}"

    except Exception as exc:
        logger.error(f"Email send failed ({provider} -> {to_email}): {exc}")
        return False, str(exc)


def build_alert_html(
    company_name: str,
    session_id: str,
    alert_type: str,
    title: str,
    message: str,
    details: Optional[dict] = None,
) -> Tuple[str, str]:
    """Build clean HTML and plain-text bodies for a WhatsApp fleet alert."""
    safe_company = html.escape(company_name or "Your Company")
    safe_session = html.escape(session_id or "unknown")
    safe_title = html.escape(title)
    safe_message = html.escape(message)
    now_utc = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M:%S UTC")

    rows_html = ""
    text_details = []
    if details:
        for k, v in details.items():
            if v is None or v == "":
                continue
            rows_html += (
                f"<tr>"
                f"<td style='padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:700;font-size:12px;text-transform:uppercase;'>{html.escape(str(k))}</td>"
                f"<td style='padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;font-size:13px;'>{html.escape(str(v))}</td>"
                f"</tr>"
            )
            text_details.append(f"- {k}: {v}")

    html_body = f"""
    <div style="font-family:Arial,Helvetica,sans-serif;background:#f8fafc;padding:24px;">
      <div style="max-width:600px;margin:0 auto;background:#ffffff;border:1px solid #e2e8f0;border-radius:16px;overflow:hidden;">
        <div style="background:linear-gradient(135deg,#5b21b6,#2563eb);padding:20px 24px;color:#ffffff;">
          <div style="font-size:11px;font-weight:800;letter-spacing:1.5px;text-transform:uppercase;opacity:0.85;">ChatLeads AI • Fleet Alert</div>
          <h2 style="margin:6px 0 0;font-size:20px;font-weight:800;">{safe_title}</h2>
        </div>
        <div style="padding:24px;">
          <p style="margin:0 0 14px;color:#0f172a;font-size:14px;line-height:1.6;">
            Hello <strong>{safe_company}</strong> Admin,
          </p>
          <p style="margin:0 0 18px;color:#334155;font-size:14px;line-height:1.6;">
            {safe_message}
          </p>
          <table style="width:100%;border-collapse:collapse;background:#f8fafc;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden;">
            <tr>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:700;font-size:12px;text-transform:uppercase;">Session / Device</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:700;font-size:13px;">{safe_session}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:700;font-size:12px;text-transform:uppercase;">Alert Type</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#dc2626;font-weight:700;font-size:13px;">{html.escape(alert_type)}</td>
            </tr>
            <tr>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#64748b;font-weight:700;font-size:12px;text-transform:uppercase;">Detected At</td>
              <td style="padding:8px 12px;border-bottom:1px solid #e2e8f0;color:#0f172a;font-weight:600;font-size:13px;">{now_utc}</td>
            </tr>
            {rows_html}
          </table>
          <p style="margin:18px 0 0;color:#64748b;font-size:12px;line-height:1.5;">
            Please open your <strong>WhatsApp Fleet</strong> page in ChatLeads AI to inspect, reset, or re-link the device if needed.
          </p>
        </div>
      </div>
    </div>
    """

    text_body = (
        f"ChatLeads AI Fleet Alert: {title}\n\n"
        f"Company: {company_name or 'Your Company'}\n"
        f"Session: {session_id}\n"
        f"Alert Type: {alert_type}\n"
        f"Detected At: {now_utc}\n\n"
        f"{message}\n\n"
        + ("\n".join(text_details) if text_details else "")
    )
    return html_body, text_body


async def notify_session_owner(
    session_id: str,
    alert_type: str,
    title: str,
    message: str,
    details: Optional[dict] = None,
) -> None:
    """Resolve session owner's alert_email and send alert (with cooldown)."""
    now = time.time()
    key = (session_id, alert_type)
    last_ts = _last_alert_sent.get(key, 0.0)
    if now - last_ts < _ALERT_COOLDOWN_SECONDS:
        logger.info(f"Skipping duplicate alert {key} (within {_ALERT_COOLDOWN_SECONDS}s cooldown).")
        return

    with Session(engine) as db:
        wa_session = db.exec(
            select(WhatsAppSession).where(WhatsAppSession.session_id == session_id)
        ).first()
        if not wa_session:
            logger.warning(f"Alert skipped: WhatsAppSession '{session_id}' not found in DB.")
            return

        owner = db.get(User, wa_session.user_id)
        if not owner:
            logger.warning(f"Alert skipped: owner user_id={wa_session.user_id} not found.")
            return

        recipient = (owner.alert_email or "").strip()
        if not recipient:
            logger.info(
                f"Alert not sent for session '{session_id}': company '{owner.company_name}' has no alert_email configured."
            )
            return

        company_label = owner.company_name or owner.display_name or "Company"

    html_body, text_body = build_alert_html(
        company_name=company_label,
        session_id=session_id,
        alert_type=alert_type,
        title=title,
        message=message,
        details=details,
    )
    ok, detail = await send_email(
        to_email=recipient,
        subject=f"[ChatLeads AI Alert] {title} ({session_id})",
        html_body=html_body,
        text_body=text_body,
    )
    if ok:
        _last_alert_sent[key] = now
        logger.info(f"📧 Alert email sent to {recipient} for session '{session_id}': {detail}")
    else:
        logger.warning(f"⚠️ Alert email failed for {recipient} ({session_id}): {detail}")
