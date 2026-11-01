from fastapi import FastAPI
from app.engine import load_artifact, health_info
from app.routers import score, model

app = FastAPI(title="Mast Power Early-Warning API", version="1.0.0")

@app.on_event("startup")
def startup():
    load_artifact()  # load joblib ONCE at startup

@app.get("/health")
def health():
    return health_info()

app.include_router(score.router, prefix="/api/v1")
app.include_router(model.router, prefix="/api/v1")
