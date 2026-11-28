import uuid
from datetime import datetime, timezone
from typing import Dict, Any, Optional
import httpx
from fastapi import APIRouter, Depends, HTTPException, status, Request
from pymongo.database import Database
from app.core.db import get_db
from app.core.config import settings
from app.core.limiter import limiter
from app.core.security import verify_password, create_access_token
from app.schemas.models import UserLogin, GoogleAuthRequest, TokenResponse, UserResponse
from app.api.deps import get_current_user
from app.core.logging import logger

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login", response_model=TokenResponse)
@limiter.limit("5/minute")
def login(request: Request, payload: UserLogin, db: Database = Depends(get_db)):
    user = db.users.find_one({"email": payload.email.lower()})
    if not user or not verify_password(payload.password, user.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password"
        )

    user_id = str(user["_id"])
    token = create_access_token({"sub": user_id, "role": user.get("role")})

    user_resp = UserResponse(
        id=user_id,
        email=user["email"],
        name=user["name"],
        role=user["role"],
        is_available=user.get("is_available", True),
        avatar_color=user.get("avatar_color", "#10B981"),
        created_at=user.get("created_at")
    )

    return TokenResponse(access_token=token, token_type="bearer", user=user_resp)


@router.get("/google/config")
def google_config():
    """Returns Google Client ID for frontend GIS initialization."""
    return {
        "client_id": settings.GOOGLE_CLIENT_ID,
        "enabled": bool(settings.GOOGLE_CLIENT_ID)
    }


@router.post("/google", response_model=TokenResponse)
def google_auth(payload: GoogleAuthRequest, db: Database = Depends(get_db)):
    """
    Authenticates a user via Google ID token (from Google One-Tap or Sign In button)
    or authorization code. Automatically creates or provisions user record.
    """
    if not settings.GOOGLE_CLIENT_ID:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Google OAuth is not configured on the server"
        )

    email: Optional[str] = None
    name: Optional[str] = None
    picture: Optional[str] = None

    # Flow A: Google ID Token (from Google Identity Services credential response)
    if payload.credential:
        try:
            with httpx.Client(timeout=10.0) as client:
                token_res = client.get(
                    "https://oauth2.googleapis.com/tokeninfo",
                    params={"id_token": payload.credential}
                )
                if token_res.status_code != 200:
                    logger.error(f"Google tokeninfo validation failed: {token_res.text}")
                    raise HTTPException(status_code=400, detail="Invalid Google ID token")

                info = token_res.json()
                email = info.get("email")
                name = info.get("name") or info.get("given_name") or email.split("@")[0].capitalize()
                picture = info.get("picture")

                # Verify audience matches client ID
                aud = info.get("aud")
                if aud != settings.GOOGLE_CLIENT_ID:
                    logger.warning(f"Google aud mismatch: got {aud}, expected {settings.GOOGLE_CLIENT_ID}")
                    raise HTTPException(status_code=400, detail="Invalid token audience")

        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Error validating Google ID token: {e}")
            raise HTTPException(status_code=400, detail=f"Google authentication failed: {str(e)}")

    # Flow B: Authorization code flow
    elif payload.code:
        try:
            with httpx.Client(timeout=10.0) as client:
                token_exchange = client.post(
                    "https://oauth2.googleapis.com/token",
                    data={
                        "client_id": settings.GOOGLE_CLIENT_ID,
                        "client_secret": settings.GOOGLE_CLIENT_SECRET,
                        "code": payload.code,
                        "grant_type": "authorization_code",
                        "redirect_uri": payload.redirect_uri or "postmessage"
                    }
                )
                if token_exchange.status_code != 200:
                    logger.error(f"Google token exchange failed: {token_exchange.text}")
                    raise HTTPException(status_code=400, detail="Failed to exchange authorization code")

                tokens = token_exchange.json()
                access_token = tokens.get("access_token")
                userinfo_res = client.get(
                    "https://www.googleapis.com/oauth2/v3/userinfo",
                    headers={"Authorization": f"Bearer {access_token}"}
                )
                if userinfo_res.status_code == 200:
                    info = userinfo_res.json()
                    email = info.get("email")
                    name = info.get("name") or email.split("@")[0].capitalize()
                    picture = info.get("picture")
        except HTTPException:
            raise
        except Exception as e:
            logger.error(f"Error exchanging Google code: {e}")
            raise HTTPException(status_code=400, detail=f"Google authorization code exchange failed: {str(e)}")
    else:
        raise HTTPException(status_code=400, detail="Must provide either credential or code")

    if not email:
        raise HTTPException(status_code=400, detail="Unable to extract verified email from Google")

    # Find or provision user
    email_clean = email.lower().strip()
    user = db.users.find_one({"email": email_clean})

    if not user:
        # Check if this is the very first user in the system (make admin) or default to agent
        user_count = db.users.count_documents({})
        assigned_role = "admin" if user_count == 0 else "agent"
        new_id = f"usr-google-{uuid.uuid4().hex[:8]}"

        user_doc = {
            "_id": new_id,
            "name": name or email_clean.split("@")[0].capitalize(),
            "email": email_clean,
            "role": assigned_role,
            "is_available": False,
            "avatar_color": "#10B981",
            "avatar_url": picture,
            "auth_provider": "google",
            "created_at": datetime.now(timezone.utc)
        }
        db.users.insert_one(user_doc)
        user = user_doc

        # Assign to general queue only by default
        gen_q = db.queues.find_one({"slug": "general"})
        if gen_q:
            db.queue_members.update_one(
                {"queue_id": gen_q["_id"], "user_id": new_id},
                {"$set": {"queue_id": gen_q["_id"], "user_id": new_id}},
                upsert=True
            )
        logger.info(f"Created new user {email_clean} ({assigned_role}) via Google OAuth")

    user_id = str(user["_id"])
    jwt_token = create_access_token({"sub": user_id, "role": user.get("role", "agent")})

    user_resp = UserResponse(
        id=user_id,
        email=user["email"],
        name=user["name"],
        role=user["role"],
        is_available=user.get("is_available", True),
        avatar_color=user.get("avatar_color", "#10B981"),
        created_at=user.get("created_at")
    )

    return TokenResponse(access_token=jwt_token, token_type="bearer", user=user_resp)


@router.get("/me", response_model=UserResponse)
def get_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return UserResponse(
        id=str(current_user["_id"]),
        email=current_user["email"],
        name=current_user["name"],
        role=current_user["role"],
        is_available=current_user.get("is_available", True),
        avatar_color=current_user.get("avatar_color", "#10B981"),
        created_at=current_user.get("created_at")
    )
