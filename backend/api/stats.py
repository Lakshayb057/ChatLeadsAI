import datetime
from fastapi import APIRouter, Depends
from sqlmodel import Session, func
from database import get_session
from models import Contact, WhatsAppSession, User, BulkContact
from core.auth import get_current_user
from core.cache import cache_get, cache_set

router = APIRouter(prefix="/stats", tags=["stats"])


@router.get("/overview")
async def get_overview_stats(
    db: Session = Depends(get_session),
    current_user: User = Depends(get_current_user),
):
    try:
        cache_key = f"stats:overview:{current_user.id}:{current_user.role}"
        cached = cache_get(cache_key)
        if cached is not None:
            return cached

        is_superadmin = current_user.role == "superadmin"

        if is_superadmin:
            total_leads = db.query(func.count(Contact.id)).scalar() or 0
            active_sessions = (
                db.query(func.count(WhatsAppSession.id))
                .filter(WhatsAppSession.status == "connected")
                .scalar()
                or 0
            )
            total_bulk = (
                db.query(func.count(BulkContact.id))
                .filter(BulkContact.status == "pending")
                .scalar()
                or 0
            )
            all_contacts = db.query(Contact).all()
            all_sessions = db.query(WhatsAppSession).all()
            all_users = db.query(User).all()
            recent_leads = (
                db.query(Contact).order_by(Contact.created_at.desc()).limit(5).all()
            )
        else:
            total_leads = (
                db.query(func.count(Contact.id))
                .filter(Contact.user_id == current_user.id)
                .scalar()
                or 0
            )
            active_sessions = (
                db.query(func.count(WhatsAppSession.id))
                .filter(
                    WhatsAppSession.status == "connected",
                    WhatsAppSession.user_id == current_user.id,
                )
                .scalar()
                or 0
            )
            total_bulk = (
                db.query(func.count(BulkContact.id))
                .filter(
                    BulkContact.status == "pending",
                    BulkContact.user_id == current_user.id,
                )
                .scalar()
                or 0
            )
            all_contacts = (
                db.query(Contact).filter(Contact.user_id == current_user.id).all()
            )
            all_sessions = (
                db.query(WhatsAppSession)
                .filter(WhatsAppSession.user_id == current_user.id)
                .all()
            )
            all_users = [current_user]
            recent_leads = (
                db.query(Contact)
                .filter(Contact.user_id == current_user.id)
                .order_by(Contact.created_at.desc())
                .limit(5)
                .all()
            )

        user_map = {u.id: u for u in all_users}

        # Leads count per session_id
        session_lead_counts = {}
        for c in all_contacts:
            sid = c.session_id or "unknown"
            session_lead_counts[sid] = session_lead_counts.get(sid, 0) + 1

        # Per-device fleet breakdown
        session_perf = []
        for s in all_sessions:
            owner = user_map.get(s.user_id)
            company_label = (
                (owner.company_name or owner.display_name or owner.email)
                if owner
                else "Unassigned"
            )
            session_perf.append(
                {
                    "name": s.session_id.replace("_", " ").capitalize(),
                    "session_id": s.session_id,
                    "company": company_label,
                    "status": s.status or "disconnected",
                    "leads": session_lead_counts.get(s.session_id, 0),
                }
            )

        # Per-company analytics (leads + connected devices + device breakdown)
        company_analytics = []
        if is_superadmin:
            company_buckets = {}
            for u in all_users:
                cname = u.company_name or u.display_name or u.email
                company_buckets[u.id] = {
                    "user_id": u.id,
                    "company": cname,
                    "leads": 0,
                    "connected_devices": 0,
                    "total_devices": 0,
                    "devices": [],
                }
            for c in all_contacts:
                if c.user_id in company_buckets:
                    company_buckets[c.user_id]["leads"] += 1
            for s in all_sessions:
                if s.user_id in company_buckets:
                    bucket = company_buckets[s.user_id]
                    bucket["total_devices"] += 1
                    if s.status == "connected":
                        bucket["connected_devices"] += 1
                    bucket["devices"].append(
                        {
                            "session_id": s.session_id,
                            "name": s.session_id.replace("_", " ").capitalize(),
                            "status": s.status or "disconnected",
                            "leads": session_lead_counts.get(s.session_id, 0),
                        }
                    )
            company_analytics = [
                {
                    "company": b["company"],
                    "leads": b["leads"],
                    "connected_devices": b["connected_devices"],
                    "total_devices": b["total_devices"],
                    "devices": b["devices"],
                }
                for b in company_buckets.values()
                if b["leads"] > 0 or b["total_devices"] > 0
            ]

        # 14-day timeline for Line Graph
        today = datetime.datetime.utcnow().date()
        day_counts = {}
        for i in range(13, -1, -1):
            d = today - datetime.timedelta(days=i)
            day_counts[d.isoformat()] = 0
        for c in all_contacts:
            if c.created_at:
                d_str = c.created_at.date().isoformat()
                if d_str in day_counts:
                    day_counts[d_str] += 1
        timeline = [
            {
                "date": d_str,
                "label": datetime.date.fromisoformat(d_str).strftime("%b %d"),
                "leads": cnt,
            }
            for d_str, cnt in day_counts.items()
        ]

        activity = [
            {
                "id": l.id,
                "name": l.extracted_name or "Anonymous",
                "time": l.created_at.isoformat() + "Z" if l.created_at else None,
                "session": l.session_id or "fleet",
                "message": l.source_message,
            }
            for l in recent_leads
        ]

        payload = {
            "is_superadmin": is_superadmin,
            "total_leads": total_leads,
            "active_fleet": active_sessions,
            "total_bulk": total_bulk,
            "summary": {
                "total_leads": total_leads,
                "active_fleet": active_sessions,
                "total_bulk": total_bulk,
            },
            "fleet": session_perf,
            "company_analytics": company_analytics,
            "timeline": timeline,
            "recent": activity,
        }
        cache_set(cache_key, payload, ttl_seconds=15)
        return payload
    except Exception as e:
        print(f"❌ Stats Error: {str(e)}")
        return {
            "is_superadmin": False,
            "total_leads": 0,
            "active_fleet": 0,
            "total_bulk": 0,
            "summary": {"total_leads": 0, "active_fleet": 0, "total_bulk": 0},
            "fleet": [],
            "company_analytics": [],
            "timeline": [],
            "recent": [],
        }
