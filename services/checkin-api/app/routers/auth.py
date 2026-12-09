from fastapi import APIRouter, Depends, HTTPException, Request, Response

from app.core import security
from app.dependencies import Caller, caller_for_account, caller_for_token, current_caller
from app.schemas.auth import LoginRequest, SignupRequest
from app.schemas.faces import Face
from app.services import accounts, groups

router = APIRouter(tags=["auth"])


@router.post("/auth/signup", status_code=201)
def signup(req: SignupRequest, response: Response) -> dict:
    """Organizer sign-up: creates their account AND their family in one step."""
    me, password_hash = accounts.signup(req)
    security.set_owner_session(response, me["userId"], password_hash)
    return me


@router.post("/auth/login")
def login(req: LoginRequest, request: Request, response: Response) -> dict:
    """One form for both: an organizer, or a member account (their groups key ring)."""
    try:
        me, password_hash = accounts.login(req)
    except HTTPException as e:
        if e.status_code != 401 or not (found := groups.account_login(req)):
            raise
        aid, password_hash = found
        c = caller_for_account(aid)
        if not c:
            raise HTTPException(409, "Your account isn't in any group anymore. Ask your organizer for a new link.") from None
        response.delete_cookie(security.OWNER_COOKIE)  # this browser acts as the member now
        security.set_account_session(response, aid, password_hash)
        security.set_member_session(response, groups.token_for(c.user_id), groups.tokens_from_request(request))
        return accounts.profile(c)
    security.set_owner_session(response, me["userId"], password_hash)
    return me


@router.post("/auth/logout")
def logout(response: Response) -> dict:
    security.clear_sessions(response)
    return {"ok": True}


@router.get("/me")
def me(c: Caller = Depends(current_caller)) -> dict:
    return accounts.profile(c)


@router.put("/me/face")
def set_face(face: Face, c: Caller = Depends(current_caller)) -> dict:
    """Save the little face you built ("Build your face"). Everyone in your group sees it."""
    return accounts.set_face(c, face)


@router.delete("/me/face")
def clear_face(c: Caller = Depends(current_caller)) -> dict:
    """Back to showing your initial."""
    return accounts.set_face(c, None)


@router.get("/m/{token}")
def open_private_link(token: str, request: Request, response: Response) -> dict:
    """What Mom's texted link opens: no password, she's just in.
    offerAccount: this phone now has 2+ groups and no account, so the app offers one."""
    c = caller_for_token(token)
    if not c:
        raise HTTPException(404, "This link doesn't work anymore. Ask your family organizer for a new one.")
    offer = groups.on_link_opened(request, c, token)
    security.set_member_session(response, token, groups.tokens_from_request(request))
    return {**accounts.profile(c), "offerAccount": offer}
