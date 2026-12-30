from fastapi import APIRouter, Depends, HTTPException, status, Query
from fastapi.security import OAuth2PasswordRequestForm
from sqlmodel import Session
from database import get_session
from models import User
from core.auth import authenticate_user, create_access_token, get_password_hash
from pydantic import BaseModel
from typing import Optional

router = APIRouter(prefix="/auth", tags=["auth"])

class UserCreate(BaseModel):
    email: str
    password: str
    display_name: Optional[str] = "User"
    company_name: Optional[str] = None
    max_sessions: Optional[int] = 5

class TokenResponse(BaseModel):
    access_token: str
    token_type: str
    role: str
    display_name: str
    email: str
    company_name: Optional[str] = None
    allow_bulk: bool = False
    allow_name: bool = True
    allow_mobile: bool = True
    allow_email: bool = True
    allow_arn: bool = True
    allow_pan: bool = True
    allow_dob: bool = True
    allow_city: bool = True
    allow_company: bool = True
    allow_designation: bool = True

class LoginRequest(BaseModel):
    email: str
    password: str
    source: Optional[str] = None

@router.post("/register")
def register(user_data: UserCreate, db: Session = Depends(get_session)):
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Public registration is disabled. Contact the Super Admin."
    )

def process_login(email: str, password: str, source: Optional[str], db: Session):
    user = authenticate_user(db, email, password)
    if not user:
        # Check if they entered superadmin email to return the precise "No superadmin exists!" error when using wrong password on console flow
        if email.lower() == "admin@chatleads.ai":
            if source != "console":
                raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No superadmin exists!")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    # Enforce Super Admin / Company Admin Source Restrictions
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is disabled. Contact Super Admin."
        )
    if user.role == "superadmin":
        if source != "console":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="No superadmin exists!"
            )
    elif source == "console":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. This portal is for Super Admin only."
        )
            
    access_token = create_access_token(data={"sub": user.email})
    return {
        "access_token": access_token,
        "token_type": "bearer",
        "role": user.role,
        "display_name": user.display_name,
        "email": user.email,
        "company_name": user.company_name,
        "max_sessions": user.max_sessions,
        "allow_bulk": user.allow_bulk,
        "allow_name": user.allow_name,
        "allow_mobile": user.allow_mobile,
        "allow_email": user.allow_email,
        "allow_arn": user.allow_arn,
        "allow_pan": user.allow_pan,
        "allow_dob": user.allow_dob,
        "allow_city": user.allow_city,
        "allow_company": user.allow_company,
        "allow_designation": user.allow_designation
    }

@router.post("/login", response_model=TokenResponse)
def login(
    source: Optional[str] = Query(None),
    form_data: OAuth2PasswordRequestForm = Depends(),
    db: Session = Depends(get_session)
):
    return process_login(form_data.username, form_data.password, source, db)

@router.post("/login-json", response_model=TokenResponse)
def login_json(
    req: LoginRequest,
    db: Session = Depends(get_session)
):
    return process_login(req.email, req.password, req.source, db)
