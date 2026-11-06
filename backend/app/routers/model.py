from fastapi import APIRouter

from app.engine import load_artifact
from app.serializers import model_card

router = APIRouter()


@router.get("/model/card")
def card():
    artifact = load_artifact()
    return model_card(artifact.get("card", {}), bool(artifact.get("demo", False)))
