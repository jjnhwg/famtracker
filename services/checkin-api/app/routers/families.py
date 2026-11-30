from fastapi import APIRouter, Depends

from app.dependencies import Caller, current_caller, current_owner
from app.schemas.families import AddMemberRequest
from app.services import accounts

router = APIRouter(tags=["families"])


@router.get("/families/{family_id}")
def get_family(family_id: str, c: Caller = Depends(current_caller)) -> dict:
    return accounts.get_family(c, family_id)


@router.post("/families/{family_id}/members", status_code=201)
def add_member(family_id: str, req: AddMemberRequest, c: Caller = Depends(current_owner)) -> dict:
    return accounts.add_member(c, family_id, req)


@router.post("/members/{user_id}/reset-link")
def reset_link(user_id: str, c: Caller = Depends(current_owner)) -> dict:
    return accounts.reset_link(c, user_id)
