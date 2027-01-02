from fastapi import APIRouter, Depends, HTTPException, status
from sqlmodel import Session, select
from database import get_session
from models import User
from core.auth import get_current_user, get_password_hash
from pydantic import BaseModel
from typing import List, Optional

router = APIRouter(prefix="/users", tags=["users"])

class UserResponse(BaseModel):
    id: int
    email: str
    display_name: str
    role: str
    company_name: Optional[str]
    max_sessions: int
    is_active: bool
    allow_bulk: bool
    allow_name: bool
    allow_mobile: bool
    allow_email: bool
    allow_arn: bool
    allow_pan: bool = True
    allow_dob: bool = True
    allow_city: bool = True
    allow_company: bool = True
    allow_designation: bool = True
    alert_email: Optional[str] = None

class CompanyUserCreate(BaseModel):
    display_name: str
    email: str
    password: str
    company_name: str
    max_sessions: int = 5
    alert_email: Optional[str] = None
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

class CompanyUserUpdate(BaseModel):
    display_name: Optional[str] = None
    email: Optional[str] = None
    password: Optional[str] = None
    company_name: Optional[str] = None
    max_sessions: Optional[int] = None
    allow_bulk: Optional[bool] = None
    allow_name: Optional[bool] = None
    allow_mobile: Optional[bool] = None
    allow_email: Optional[bool] = None
    allow_arn: Optional[bool] = None
    allow_pan: Optional[bool] = None
    allow_dob: Optional[bool] = None
    allow_city: Optional[bool] = None
    allow_company: Optional[bool] = None
    allow_designation: Optional[bool] = None
    alert_email: Optional[str] = None

@router.get("/", response_model=List[UserResponse])
def list_users(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session)
):
    # Strictly authorize Super Admin role
    if current_user.role != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Only Super Admins can manage companies."
        )
    
    # Select all users who are not superadmins
    statement = select(User).where(User.role == "user").order_by(User.created_at.desc())
    users = db.exec(statement).all()
    return users

@router.post("/create", response_model=UserResponse)
def create_company_user(
    payload: CompanyUserCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session)
):
    if current_user.role != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Only Super Admins can manage companies."
        )
        
    # Check if user already exists
    existing = db.exec(select(User).where(User.email == payload.email)).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A user with this email address already exists."
        )
        
    new_user = User(
        email=payload.email,
        hashed_password=get_password_hash(payload.password),
        display_name=payload.display_name,
        role="user",
        company_name=payload.company_name,
        max_sessions=payload.max_sessions,
        allow_bulk=payload.allow_bulk,
        allow_name=payload.allow_name,
        allow_mobile=payload.allow_mobile,
        allow_email=payload.allow_email,
        allow_arn=payload.allow_arn,
        allow_pan=payload.allow_pan,
        allow_dob=payload.allow_dob,
        allow_city=payload.allow_city,
        allow_company=payload.allow_company,
        allow_designation=payload.allow_designation,
        alert_email=(payload.alert_email or "").strip() or None
    )
    
    db.add(new_user)
    db.commit()
    db.refresh(new_user)
    return new_user

@router.delete("/{user_id}")
def delete_company_user(
    user_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session)
):
    if current_user.role != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Only Super Admins can manage companies."
        )
        
    target_user = db.get(User, user_id)
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Company user not found."
        )
        
    if target_user.role == "superadmin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot delete Super Admin account."
        )
        
    db.delete(target_user)
    db.commit()
    return {"status": "success", "message": "Company user successfully removed."}

@router.put("/{user_id}", response_model=UserResponse)
def update_company_user(
    user_id: int,
    payload: CompanyUserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_session)
):
    if current_user.role != "superadmin":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Forbidden: Only Super Admins can manage companies."
        )
        
    target_user = db.get(User, user_id)
    if not target_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Company user not found."
        )
        
    if target_user.role == "superadmin":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot edit Super Admin account."
        )

    if payload.email and payload.email != target_user.email:
        existing = db.exec(select(User).where(User.email == payload.email)).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="A user with this email address already exists."
            )
        target_user.email = payload.email

    if payload.display_name:
        target_user.display_name = payload.display_name
    if payload.company_name:
        target_user.company_name = payload.company_name
    if payload.max_sessions is not None:
        target_user.max_sessions = payload.max_sessions
    if payload.allow_bulk is not None:
        target_user.allow_bulk = payload.allow_bulk
    if payload.allow_name is not None:
        target_user.allow_name = payload.allow_name
    if payload.allow_mobile is not None:
        target_user.allow_mobile = payload.allow_mobile
    if payload.allow_email is not None:
        target_user.allow_email = payload.allow_email
    if payload.allow_arn is not None:
        target_user.allow_arn = payload.allow_arn
    if payload.allow_pan is not None:
        target_user.allow_pan = payload.allow_pan
    if payload.allow_dob is not None:
        target_user.allow_dob = payload.allow_dob
    if payload.allow_city is not None:
        target_user.allow_city = payload.allow_city
    if payload.allow_company is not None:
        target_user.allow_company = payload.allow_company
    if payload.allow_designation is not None:
        target_user.allow_designation = payload.allow_designation
    if payload.alert_email is not None:
        target_user.alert_email = payload.alert_email.strip() or None
    if payload.password:
        target_user.hashed_password = get_password_hash(payload.password)

    db.add(target_user)
    db.commit()
    db.refresh(target_user)
    return target_user
