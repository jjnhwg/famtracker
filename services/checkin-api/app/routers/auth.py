from fastapi import APIRouter, Depends, HTTPException, Response

from app.core import security
from app.dependencies import Caller, caller_for_token, current_caller
from app.schemas.auth import LoginRequest, SignupRequest
from app.services import accounts

router = APIRouter(tags=["auth"])


@router.post("/auth/signup", status_code=201)
def signup(req: SignupRequest, response: Response) -> dict:
    """Organizer sign-up: creates their account AND their family in one step."""
    me, password_hash = accounts.signup(req)
    security.set_owner_session(response, me["userId"], password_hash)
    return me


@router.post("/auth/login")
def login(req: LoginRequest, response: Response) -> dict:
    me, password_hash = accounts.login(req)
    security.set_owner_session(response, me["userId"], password_hash)
    return me


@router.post("/auth/logout")
def logout(response: Response) -> dict:
    security.clear_sessions(response)
    return {"ok": True}


@router.get("/me")
def me(c: Caller = Depends(current_caller)) -> dict:
    return accounts.profile(c)


@router.get("/m/{token}")
def open_private_link(token: str, response: Response) -> dict:
    """What Mom's texted link opens: no password, she's just in."""
    c = caller_for_token(token)
    if not c:
        raise HTTPException(404, "This link doesn't work anymore. Ask your family organizer for a new one.")
    security.set_member_session(response, token)
    return accounts.profile(c)
