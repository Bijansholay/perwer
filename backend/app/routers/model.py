from fastapi import APIRouter
router = APIRouter()

@router.get("/model/card")
def card():
    raise NotImplementedError
