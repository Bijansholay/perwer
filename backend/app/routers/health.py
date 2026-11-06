from fastapi import APIRouter

from app.engine import health_info

router = APIRouter()


@router.get("/health")
def health():
    return health_info()
