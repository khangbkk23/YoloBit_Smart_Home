# main.py - API chuyên trách cho phần AI
from fastapi import FastAPI
from pydantic import BaseModel
from src.services.prediction import predict_logic
import uvicorn

app = FastAPI(title="YoloHome AI Microservice")

class SensorDataPayload(BaseModel):
    data: list

@app.get("/")
def home():
    return {"message": "AI Service running"}

@app.post("/predict")
def predict_route(payload: SensorDataPayload):
    # Trích xuất data từ payload và đưa vào hàm logic
    result = predict_logic(payload.data)
    return {"prediction": result, "status": "success"}

if __name__ == "__main__":
    uvicorn.run(app, host="0.0.0.0", port=8000)
