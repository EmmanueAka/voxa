import os
import random
import secrets
import string
from datetime import datetime, timedelta, timezone
from typing import Literal, Optional
from urllib.parse import quote

from fastapi import Depends, FastAPI, Header, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlmodel import Session, select

from models import OtpSession, User, get_session, init_db

from fastapi.responses import HTMLResponse, PlainTextResponse


app = FastAPI(title="Voxa Auth API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

VOXA_WHATSAPP_NUMBER = "15558273396"
META_WEBHOOK_VERIFY_TOKEN = os.getenv("META_WEBHOOK_VERIFY_TOKEN", "voxa_meta_verify_2026")


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def is_expired(expires_at: datetime) -> bool:
    if expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)
    return utc_now() > expires_at


@app.on_event("startup")
def on_startup():
    init_db()


# --- Schemas ---
class RequestOtpBody(BaseModel):
    phone_number: str
    channel: Literal["sms", "whatsapp"] = "sms"


class VerifyOtpBody(BaseModel):
    phone_number: str
    code: str


class RestoreSessionBody(BaseModel):
    phone_number: str
    auth_token: str


class UpdateProfileBody(BaseModel):
    phone_number: str
    display_name: str


# --- Health Check ---
@app.get("/")
def health_check():
    return {"status": "online", "service": "Voxa Auth API"}


# --- Step 1: Request SMS OTP or WhatsApp Verification ---
@app.post("/auth/request-otp")
def request_otp(body: RequestOtpBody, db: Session = Depends(get_session)):
    phone = body.phone_number.strip().replace(" ", "")
    six_digit_code = "".join(random.choices(string.digits, k=6))
    expires_at = utc_now() + timedelta(minutes=10)

    otp_record = db.get(OtpSession, phone)
    if otp_record:
        otp_record.code = six_digit_code
        otp_record.channel = body.channel
        otp_record.expires_at = expires_at
        otp_record.verified = False
    else:
        otp_record = OtpSession(
            phone_number=phone,
            code=six_digit_code,
            channel=body.channel,
            expires_at=expires_at,
            verified=False,
        )

    db.add(otp_record)
    db.commit()

    if body.channel == "whatsapp":
        wa_code = f"VOXA-{six_digit_code}"
        text = f"Verify my Voxa number: {wa_code}"
        wa_url = f"https://wa.me/{VOXA_WHATSAPP_NUMBER}?text={quote(text)}"
        print(f"[DEV WHATSAPP] {phone} -> {wa_code} | URL: {wa_url}")
        return {
            "phone_number": phone,
            "channel": "whatsapp",
            "whatsapp_url": wa_url,
            "whatsapp_code": wa_code,
            "expires_in_seconds": 600,
        }

    print(f"[DEV SMS] Sending OTP {six_digit_code} to {phone}")
    return {
        "phone_number": phone,
        "channel": "sms",
        "expires_in_seconds": 600,
    }


# --- Step 2A: Verify 6-Digit SMS Code ---
@app.post("/auth/verify-otp")
def verify_otp(body: VerifyOtpBody, db: Session = Depends(get_session)):
    phone = body.phone_number.strip().replace(" ", "")
    otp_record = db.get(OtpSession, phone)

    if not otp_record:
        raise HTTPException(status_code=404, detail="No active verification session")

    if is_expired(otp_record.expires_at):
        raise HTTPException(status_code=400, detail="Verification code expired")

    if otp_record.code != body.code.strip():
        raise HTTPException(status_code=400, detail="Incorrect 6-digit code")

    otp_record.verified = True
    token = secrets.token_urlsafe(32)

    user = db.exec(select(User).where(User.phone_number == phone)).first()
    if not user:
        user = User(phone_number=phone, auth_token=token)
    else:
        user.auth_token = token

    db.add(otp_record)
    db.add(user)
    db.commit()

    return {"verified": True, "auth_token": token}


# --- Step 2B: Meta WhatsApp Webhook Handshake & Incoming Verification ---
@app.get("/webhook/whatsapp")
def verify_meta_webhook(
        hub_mode: str = Query(None, alias="hub.mode"),
        hub_verify_token: str = Query(None, alias="hub.verify_token"),
        hub_challenge: str = Query(None, alias="hub.challenge"),
):
    if hub_mode == "subscribe" and hub_verify_token == META_WEBHOOK_VERIFY_TOKEN:
        return PlainTextResponse(content=hub_challenge, status_code=200)
    raise HTTPException(status_code=403, detail="Invalid Meta verify token")


@app.post("/webhook/whatsapp")
async def receive_whatsapp_message(request: Request, db: Session = Depends(get_session)):
    payload = await request.json()

    try:
        entries = payload.get("entry", [])
        if not entries:
            return {"status": "ignored_empty_entry"}

        changes = entries[0].get("changes", [])
        if not changes:
            return {"status": "ignored_empty_changes"}

        value = changes[0].get("value", {})
        messages = value.get("messages", [])

        if not messages:
            return {"status": "ignored_non_message_event"}

        message = messages[0]
        sender_raw = message.get("from", "")
        message_text = message.get("text", {}).get("body", "")

        sender_phone = f"+{sender_raw}" if not sender_raw.startswith("+") else sender_raw
        otp_record = db.get(OtpSession, sender_phone)

        if not otp_record:
            return {"status": "no_pending_session"}

        if is_expired(otp_record.expires_at):
            return {"status": "expired"}

        if f"VOXA-{otp_record.code}" in message_text.upper():
            otp_record.verified = True
            token = secrets.token_urlsafe(32)

            user = db.exec(select(User).where(User.phone_number == sender_phone)).first()
            if not user:
                user = User(phone_number=sender_phone, auth_token=token)
            else:
                user.auth_token = token

            db.add(otp_record)
            db.add(user)
            db.commit()
            return {"status": "verified", "phone_number": sender_phone}

        return {"status": "code_mismatch"}

    except Exception as e:
        print(f"[WHATSAPP WEBHOOK ERROR] {e}")
        return {"status": "error_handled"}


# --- Step 2C: Polling Endpoint for Expo App ---
@app.get("/auth/status/{phone_number}")
def check_auth_status(phone_number: str, db: Session = Depends(get_session)):
    phone = phone_number.strip().replace(" ", "")
    otp_record = db.get(OtpSession, phone)

    if not otp_record:
        raise HTTPException(status_code=404, detail="Session not found")

    if otp_record.verified:
        user = db.exec(select(User).where(User.phone_number == phone)).first()
        return {
            "verified": True,
            "auth_token": user.auth_token if user else None,
        }

    return {"verified": False}


# --- Step 3: Save User Display Name ---
@app.post("/users/profile")
def update_profile(
        body: UpdateProfileBody,
        authorization: Optional[str] = Header(default=None),
        db: Session = Depends(get_session),
):
    phone = body.phone_number.strip().replace(" ", "")
    user = db.exec(select(User).where(User.phone_number == phone)).first()

    if not user:
        raise HTTPException(status_code=404, detail="User not found")

    if not authorization or not authorization.startswith("Bearer "):
        raise HTTPException(status_code=401, detail="Missing authorization token")

    token = authorization.replace("Bearer ", "").strip()
    if user.auth_token != token:
        raise HTTPException(status_code=401, detail="Invalid authorization token")

    user.display_name = body.display_name.strip()
    db.add(user)
    db.commit()
    db.refresh(user)

    return {
        "status": "updated",
        "phone_number": user.phone_number,
        "display_name": user.display_name,
    }


# --- Restore Session on App Reopen ---
@app.post("/auth/restore-session")
def restore_session(body: RestoreSessionBody, db: Session = Depends(get_session)):
    phone = body.phone_number.strip().replace(" ", "")
    user = db.exec(select(User).where(User.phone_number == phone)).first()

    if not user or not user.auth_token or user.auth_token != body.auth_token.strip():
        raise HTTPException(status_code=401, detail="Invalid or expired session")

    return {
        "authenticated": True,
        "phone_number": user.phone_number,
        "display_name": user.display_name,
    }
@app.get("/privacy-policy", response_class=HTMLResponse)
def privacy_policy():
    return """
    <html>
      <head><title>Voxa Privacy Policy</title></head>
      <body style="font-family: sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #121e1c;">
        <h1>Privacy Policy for Voxa</h1>
        <p><strong>Effective Date:</strong> November 30, 2026</p>
        <p>Voxa ("we," "our," or "us") collects your phone number, display name, and authentication tokens solely to verify your identity via SMS or WhatsApp Cloud API and maintain your user session.</p>
        <h3>How We Use & Protect Data</h3>
        <ul>
          <li><strong>Authentication:</strong> Your phone number and incoming WhatsApp verification code are used strictly to confirm account ownership.</li>
          <li><strong>No Third-Party Selling:</strong> We never sell, rent, or trade your personal information. Data is processed via Meta Platforms, Inc. (WhatsApp Cloud API) solely for verification delivery.</li>
          <li><strong>Retention:</strong> One-time verification codes expire automatically after 10 minutes.</li>
        </ul>
        <p>For privacy inquiries, contact <strong>support@voxaconnect.app</strong> (Lagos, Nigeria).</p>
      </body>
    </html>
    """


@app.get("/terms-of-service", response_class=HTMLResponse)
def terms_of_service():
    return """
    <html>
      <head><title>Voxa Terms of Service</title></head>
      <body style="font-family: sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #121e1c;">
        <h1>Terms of Service for Voxa</h1>
        <p><strong>Effective Date:</strong> November 30, 2026</p>
        <p>By creating an account or using the Voxa mobile application, you agree to these Terms of Service:</p>
        <ul>
          <li><strong>Account Ownership:</strong> You must register using a valid mobile phone number that you own and control.</li>
          <li><strong>Acceptable Use:</strong> You agree not to misuse Voxa's SMS or WhatsApp verification services, automate spam requests, or attempt unauthorized access to other accounts.</li>
          <li><strong>Service Availability:</strong> Voxa is provided on an "as-is" basis and may update features or security requirements at any time.</li>
        </ul>
        <p>Questions regarding these terms may be sent to <strong>support@voxaconnect.app</strong>.</p>
      </body>
    </html>
    """


@app.get("/data-deletion", response_class=HTMLResponse)
def data_deletion():
    return """
    <html>
      <head><title>Voxa User Data Deletion Instructions</title></head>
      <body style="font-family: sans-serif; max-width: 720px; margin: 40px auto; padding: 0 20px; line-height: 1.6; color: #121e1c;">
        <h1>User Data Deletion Instructions</h1>
        <p><strong>Effective Date:</strong> November 30, 2026</p>
        <p>If you wish to delete your Voxa account and all associated data (including your phone number, display name, and verification history), follow either method below:</p>
        <ol>
          <li><strong>Email Request:</strong> Send an email to <strong>support@voxaconnect.app</strong> with the subject line <em>"Delete My Voxa Account"</em> and include your registered phone number in international format (e.g., +234...).</li>
          <li><strong>In-App Sign Out & Removal:</strong> Open the Voxa app, navigate to Account Settings, and select <strong>Delete Account</strong>.</li>
        </ol>
        <p>All associated database records are permanently erased within <strong>48 hours</strong> of receiving a verified deletion request.</p>
      </body>
    </html>
    """
