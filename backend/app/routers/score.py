from fastapi import APIRouter, UploadFile, File
router = APIRouter()

@router.post("/score")
async def score(file: UploadFile = File(...)):
    raise NotImplementedError

@router.post("/score/explain")
async def explain(site_id: str, file: UploadFile = File(...)):
    raise NotImplementedError

@router.get("/template")
def template():
    raise NotImplementedError
