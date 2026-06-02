# ai_service/main.py
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import uvicorn

# from src.services.prediction import predict_logic

from src.api import face,speech

app = FastAPI(title="YoloHome AI Microservice")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

class SensorDataPayload(BaseModel):
    data: list

# POST /api/v1/face/recognize
app.include_router(face.router)
app.include_router(speech.router)
@app.get("/")
def home():
    return {"message": "YoloHome AI Service is running flawlessly 🚀"}

# @app.post("/predict")
# def predict_route(payload: SensorDataPayload):
#     result = predict_logic(payload.data)
#     return {"prediction": result, "status": "success"}

if __name__ == "__main__":
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)