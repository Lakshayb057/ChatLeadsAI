import base64
import os
from typing import Optional
import httpx


async def upload_utr_image(image_bytes: bytes) -> Optional[str]:
    """Upload a UTR/transaction screenshot to imgbb and return its public URL."""
    api_key = os.getenv("IMGBB_API_KEY", "").strip()
    if not api_key or not image_bytes:
        return None

    try:
        encoded = base64.b64encode(image_bytes).decode("utf-8")
        async with httpx.AsyncClient(timeout=20.0) as client:
            resp = await client.post(
                "https://api.imgbb.com/1/upload",
                data={"key": api_key, "image": encoded},
            )
        if resp.status_code != 200:
            print(f"❌ imgbb upload failed ({resp.status_code}): {resp.text[:200]}")
            return None

        payload = resp.json()
        data = payload.get("data") or {}
        url = data.get("url") or data.get("display_url")
        if url:
            print(f"🖼️ UTR image uploaded to imgbb: {url}")
        return url
    except Exception as e:
        print(f"❌ imgbb upload error: {e}")
        return None
