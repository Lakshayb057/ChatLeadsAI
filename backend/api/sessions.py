from fastapi import APIRouter, Depends, HTTPException, status, Header
from sqlmodel import Session, select
from database import get_session, engine
from models import WhatsAppSession, User
from pydantic import BaseModel
from typing import Optional, List
import httpx
import datetime
import os
import asyncio
from core.auth import get_current_user
from core.cache import cache_get, cache_set, cache_invalidate_prefix

WHATSAPP_SERVICE_URL = os.getenv("WHATSAPP_SERVICE_URL", "http://localhost:8001").rstrip("/")

async def call_whatsapp_hub(endpoint: str, data: dict, max_retries: int = 3) -> httpx.Response:
    url = f"{WHATSAPP_SERVICE_URL}/{endpoint.lstrip('/')}"
    # Use a large timeout to accommodate Render free-tier cold starts (up to 60 seconds)
    timeout = httpx.Timeout(60.0, connect=30.0)
    
    for attempt in range(max_retries + 1):
        try:
            print(f"📡 Calling WhatsApp Hub: POST {url} (attempt {attempt + 1}/{max_retries + 1})...")
            async with httpx.AsyncClient(timeout=timeout) as client:
                response = await client.post(url, json=data)
                
                # If we get a 502/503, Render is likely spinning up the container
                if response.status_code in (502, 503) and attempt < max_retries:
                    wait_time = 5.0 + (attempt * 5.0)
                    print(f"⏳ WhatsApp Hub returned status {response.status_code} (cold start?). Retrying in {wait_time}s...")
                    await asyncio.sleep(wait_time)
                    continue
                
                response.raise_for_status()
                return response
        except (httpx.HTTPStatusError, httpx.RequestError) as e:
            if attempt == max_retries:
                print(f"❌ Failed to reach WhatsApp Hub after {max_retries + 1} attempts: {e}")
                raise e
            wait_time = 5.0 + (attempt * 5.0)
            print(f"⚠️ Error calling WhatsApp Hub ({e}). Retrying in {wait_time}s...")
            await asyncio.sleep(wait_time)

router = APIRouter(prefix="/sessions", tags=["sessions"])

class QRSync(BaseModel):
    session_id: str
    qr_code: str
    status: Optional[str] = "linking"
    phone_number: Optional[str] = None
    wa_jid: Optional[str] = None
    wa_name: Optional[str] = None
    platform: Optional[str] = None
    alert_reason: Optional[str] = None


class InternalAlertRequest(BaseModel):
    session_id: str
    alert_type: str
    title: str
    message: str
    details: Optional[dict] = None


class BackfillRequest(BaseModel):
    session_id: Optional[str] = None
    start_time: str
    end_time: str

@router.get("/internal/fleet")
async def internal_fleet_sessions(
    x_internal_secret: Optional[str] = Header(default=None),
    db: Session = Depends(get_session),
):
    expected = os.getenv("INTERNAL_API_SECRET", "").strip()
    if expected and x_internal_secret != expected:
        raise HTTPException(status_code=403, detail="Forbidden")
    sessions = db.query(WhatsAppSession).all()
    return [{"session_id": s.session_id, "status": s.status} for s in sessions]

@router.post("/internal/alert")
async def internal_session_alert(
    payload: InternalAlertRequest,
    x_internal_secret: Optional[str] = Header(default=None),
):
    expected = os.getenv("INTERNAL_API_SECRET", "").strip()
    if expected and x_internal_secret != expected:
        raise HTTPException(status_code=403, detail="Forbidden")

    from services.email_service import notify_session_owner
    asyncio.create_task(
        notify_session_owner(
            session_id=payload.session_id,
            alert_type=payload.alert_type,
            title=payload.title,
            message=payload.message,
            details=payload.details,
        )
    )
    return {"status": "queued"}


@router.post("/update-qr")
async def update_qr(data: QRSync, db: Session = Depends(get_session)):
    try:
        print(f">>> SYNC START: {data.session_id} [{data.status}]")
        
        # 1. Ensure User 1 exists (Fail-safe)
        user = db.get(User, 1)
        if not user:
            print("!!! WARNING: Admin user missing. Auto-creating...")
            from core.auth import get_password_hash
            user = User(id=1, email="admin@chatleads.ai", hashed_password=get_password_hash("admin123"), is_active=True)
            db.add(user)
            db.commit()
            db.refresh(user)

        # 2. Find or Create Session
        statement = select(WhatsAppSession).where(WhatsAppSession.session_id == data.session_id)
        session = db.exec(statement).first()
        
        prev_status = session.status if session else None
        prev_phone = session.phone_number if session else None
        prev_jid = session.wa_jid if session else None

        if not session:
            print(f"Creating new session record: {data.session_id}")
            session = WhatsAppSession(
                user_id=1, 
                session_id=data.session_id, 
                status=data.status or "linking",
                qr_code=data.qr_code,
                phone_number=data.phone_number,
                wa_jid=data.wa_jid,
                wa_name=data.wa_name,
                platform=data.platform,
                last_seen=datetime.datetime.utcnow()
            )
            db.add(session)
        else:
            print(f"Updating existing session: {data.session_id}")
            session.qr_code = data.qr_code
            session.status = data.status or "linking"
            if data.phone_number is not None:
                session.phone_number = data.phone_number
            if data.wa_jid is not None:
                session.wa_jid = data.wa_jid
            if data.wa_name is not None:
                session.wa_name = data.wa_name
            if data.platform is not None:
                session.platform = data.platform
            if data.status == "disconnected":
                session.phone_number = None
                session.wa_jid = None
                session.wa_name = None
                session.platform = None
            session.last_seen = datetime.datetime.utcnow()
            db.add(session)
        
        # 3. Save to Database
        db.commit()
        db.refresh(session)
        cache_invalidate_prefix("sessions:")
        cache_invalidate_prefix("stats:")
        print(f"✅ DB Updated: {session.session_id} -> {session.status}")

        # 3b. Fire email alerts on session mismatch or disconnect
        from services.email_service import notify_session_owner
        if (
            data.status == "connected"
            and prev_phone
            and data.phone_number
            and prev_phone != data.phone_number
        ):
            asyncio.create_task(
                notify_session_owner(
                    session_id=data.session_id,
                    alert_type="session_db_mismatch",
                    title="WhatsApp Session / DB Mismatch Detected",
                    message=(
                        f"Session '{data.session_id}' reconnected with a different WhatsApp number "
                        f"than the one stored in the database."
                    ),
                    details={
                        "Previous Phone": prev_phone,
                        "New Phone": data.phone_number,
                        "Previous JID": prev_jid or "N/A",
                        "New JID": data.wa_jid or "N/A",
                    },
                )
            )
        elif data.status == "disconnected" and prev_status != "disconnected":
            asyncio.create_task(
                notify_session_owner(
                    session_id=data.session_id,
                    alert_type="session_disconnected",
                    title="WhatsApp Device Disconnected",
                    message=(
                        f"WhatsApp session '{data.session_id}' has disconnected and stopped capturing leads."
                    ),
                    details={
                        "Previous Status": prev_status or "unknown",
                        "Previous Phone": prev_phone or "N/A",
                        "Reason": data.alert_reason or "Device unlinked or session expired",
                    },
                )
            )

        # 4. Broadcast Real-Time Update
        try:
            from core.ws import manager
            await manager.broadcast({
                "event": "session_updated", 
                "data": {"status": session.status, "qr": session.qr_code}
            })
            print("📡 WebSocket Broadcast Sent")
        except Exception as ws_err:
            print(f"Non-critical WS Error: {ws_err}")
            
        return {"status": "success", "session": data.session_id}

    except Exception as e:
        print(f"❌ CRITICAL ERROR in update_qr: {str(e)}")
        import traceback
        traceback.print_exc()
        db.rollback()
        raise HTTPException(status_code=500, detail=f"Database Sync Error: {str(e)}")

@router.post("/create")
async def create_new_session(
    data: dict,
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    session_id = data.get("session_id")
    if not session_id:
        raise HTTPException(status_code=400, detail="Missing session_id")
        
    # Enforce Session Limits Quota (Superadmin is exempt)
    if current_user.role != "superadmin":
        active_count = db.query(WhatsAppSession).filter(WhatsAppSession.user_id == current_user.id).count()
        if active_count >= current_user.max_sessions:
            raise HTTPException(
                status_code=400,
                detail=f"Your company's active device limit has been reached ({current_user.max_sessions} max). Please contact the Super Admin."
            )
    
    # Notify WhatsApp Hub to start new instance
    try:
        await call_whatsapp_hub("sessions/start", {"session_id": session_id})
    except Exception as e:
        print(f"Error starting session in Hub: {e}")

    # Map to current authenticated user
    user_id = current_user.id if current_user else 1

    session = db.query(WhatsAppSession).filter(WhatsAppSession.session_id == session_id).first()
    if not session:
        session = WhatsAppSession(user_id=user_id, session_id=session_id, status="linking")
        db.add(session)
        db.commit()
        cache_invalidate_prefix("sessions:")
        cache_invalidate_prefix("stats:")
    
    return {"status": "initializing", "session_id": session_id}

@router.post("/revoke/{session_id}")
async def revoke_session(
    session_id: str,
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    session = db.query(WhatsAppSession).filter(WhatsAppSession.session_id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if current_user.role != "superadmin" and session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You do not own this session")
    
    try:
        await call_whatsapp_hub("logout", {"session_id": session_id})
    except Exception as e:
        print(f"Error calling WhatsApp service: {e}")
    
    session.status = "disconnected"
    session.qr_code = None
    db.add(session)
    db.commit()
    cache_invalidate_prefix("sessions:")
    cache_invalidate_prefix("stats:")

    from core.ws import manager
    await manager.broadcast({
        "event": "session_updated", 
        "data": {"status": "disconnected", "qr": None}
    })

    return {"status": "revoked"}

@router.post("/reset/{session_id}")
async def reset_session(
    session_id: str,
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    session = db.query(WhatsAppSession).filter(WhatsAppSession.session_id == session_id).first()
    if not session:
        raise HTTPException(status_code=404, detail="Session not found")
    if current_user.role != "superadmin" and session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden: You do not own this session")

    try:
        await call_whatsapp_hub("sessions/reset", {"session_id": session_id})
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"WhatsApp Hub reset failed: {e}")

    session.status = "linking"
    session.qr_code = None
    session.last_seen = datetime.datetime.utcnow()
    db.add(session)
    db.commit()
    db.refresh(session)
    cache_invalidate_prefix("sessions:")
    cache_invalidate_prefix("stats:")

    try:
        from core.ws import manager
        await manager.broadcast({
            "event": "session_updated",
            "data": {"status": "linking", "qr": None, "session_id": session_id}
        })
    except Exception as ws_err:
        print(f"Non-critical WS Error: {ws_err}")

    return {"status": "resetting", "session_id": session_id}

@router.get("/status/{session_id}")
async def get_status(
    session_id: str,
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    session = db.query(WhatsAppSession).filter(WhatsAppSession.session_id == session_id).first()
    if not session:
        return {"status": "disconnected", "qr": None}
    if current_user.role != "superadmin" and session.user_id != current_user.id:
        raise HTTPException(status_code=403, detail="Forbidden: Access denied")
    return {"status": session.status, "qr": session.qr_code}

@router.get("/")
async def list_sessions(
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    cache_key = f"sessions:list:{current_user.id}:{current_user.role}"
    cached = cache_get(cache_key)
    if cached is not None:
        return cached

    if current_user.role == "superadmin":
        sessions = db.query(WhatsAppSession).all()
    else:
        sessions = db.query(WhatsAppSession).filter(WhatsAppSession.user_id == current_user.id).all()
    
    result = []
    for s in sessions:
        owner = db.get(User, s.user_id)
        item = {
            "id": s.id,
            "session_id": s.session_id,
            "status": s.status,
            "qr_code": s.qr_code,
            "last_seen": s.last_seen.isoformat() + "Z" if s.last_seen else None,
            "user_id": s.user_id,
            "owner_company": owner.company_name if owner else None,
            "owner_name": owner.display_name if owner else None,
            "owner_email": owner.email if owner else None,
        }
        if current_user.role == "superadmin":
            item["phone_number"] = s.phone_number
            item["wa_name"] = s.wa_name
            item["platform"] = s.platform
        result.append(item)
    cache_set(cache_key, result, ttl_seconds=15)
    return result

@router.delete("/{session_id}")
async def delete_session(
    session_id: str,
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user)
):
    try:
        session = db.query(WhatsAppSession).filter(WhatsAppSession.session_id == session_id).first()
        if not session:
            raise HTTPException(status_code=404, detail="Session not found")
        if current_user.role != "superadmin" and session.user_id != current_user.id:
            raise HTTPException(status_code=403, detail="Forbidden: You do not own this session")
        
        # 1. KILL the instance in the WhatsApp Hub
        try:
            await call_whatsapp_hub("sessions/stop", {"session_id": session_id})
            
            # Give the device time to process the remote logout signal
            await asyncio.sleep(2)
        except Exception as e:
            print(f"Non-critical: Hub stop failed: {e}")

        # 2. ANNIHILATE from database
        db.delete(session)
        db.commit()
        cache_invalidate_prefix("sessions:")
        cache_invalidate_prefix("stats:")
        print(f"🔥 Session {session_id} permanently removed from database.")

        # 3. Notify frontend
        from core.ws import manager
        await manager.broadcast({
            "event": "session_updated", 
            "data": {"status": "deleted", "session_id": session_id}
        })

        return {"status": "deleted"}
    except HTTPException as he:
        raise he
    except Exception as e:
        db.rollback()
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/backfill")
async def backfill_session_messages(
    payload: BackfillRequest,
    current_user: User = Depends(get_current_user)
):
    if current_user.role != "superadmin":
        raise HTTPException(status_code=403, detail="Forbidden: Super Admin only")

    try:
        start_dt = datetime.datetime.fromisoformat(payload.start_time.replace("Z", "+00:00"))
        end_dt = datetime.datetime.fromisoformat(payload.end_time.replace("Z", "+00:00"))
    except ValueError:
        raise HTTPException(status_code=400, detail="Invalid start_time or end_time format")

    if start_dt > end_dt:
        raise HTTPException(status_code=400, detail="start_time must be before end_time")

    try:
        res = await call_whatsapp_hub("sessions/backfill", {
            "session_id": payload.session_id or None,
            "start_ts": int(start_dt.timestamp()),
            "end_ts": int(end_dt.timestamp())
        })
        cache_invalidate_prefix("contacts:")
        cache_invalidate_prefix("stats:")
        return res.json()
    except Exception as e:
        raise HTTPException(status_code=502, detail=f"WhatsApp Hub backfill failed: {e}")
