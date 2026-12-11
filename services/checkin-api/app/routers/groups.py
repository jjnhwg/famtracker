from fastapi import APIRouter, Depends, Request, Response

from app.core import security
from app.dependencies import Caller, current_caller
from app.schemas.auth import AccountRequest, SwitchRequest
from app.services import groups

router = APIRouter(tags=["groups"])


@router.get("/groups")
def list_groups(request: Request, c: Caller = Depends(current_caller)) -> dict:
    """The groups this phone (or the signed-in account) can switch between."""
    return groups.list_groups(request, c)


@router.post("/groups/switch")
def switch(req: SwitchRequest, request: Request, response: Response, _c: Caller = Depends(current_caller)) -> dict:
    """Act as your profile in another group. Returns its token so the tab can use it too."""
    profile, token = groups.switch(request, req.userId)
    security.set_member_session(response, token, groups.tokens_from_request(request))
    return {**profile, "token": token}


@router.post("/accounts", status_code=201)
def create_account(req: AccountRequest, request: Request, response: Response,
                   c: Caller = Depends(current_caller)) -> dict:
    """A member signs up so every group on this phone follows them to any phone."""
    aid, password_hash = groups.create_account(request, c, req)
    security.set_account_session(response, aid, password_hash)
    return {"ok": True, "email": req.email}
