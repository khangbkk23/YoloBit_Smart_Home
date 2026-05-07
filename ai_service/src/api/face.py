from fastapi import APIRouter, UploadFile, File, HTTPException
from src.services.face_recognition import FaceRecognitionService

router = APIRouter(prefix="/api/v1/face", tags=["Face Recognition"])

try:
    face_service = FaceRecognitionService()
    print("[INFO] AI Embedding Service loaded successfully.")
except Exception as e:
    print(f"[ERROR] Failed to load AI Service: {e}")
    face_service = None 

@router.post("/recognize")
async def recognize_face(file: UploadFile = File(...)):
    if face_service is None:
        raise HTTPException(status_code=503, detail="AI Service is currently unavailable. Check model paths.")

    if not file.content_type.startswith("image/"):
        raise HTTPException(status_code=400, detail="Payload must be an image file.")
        
    try:
        contents = await file.read()
        print(f"[DEBUG] Received file: {file.filename}, Size: {len(contents)} bytes, Type: {file.content_type}")
        result = face_service.predict(contents)
        print(f"[DEBUG] Recognition result: {result.get('status')}, faces: {len(result.get('faces', []))}")
        return result
        
    except Exception as e:
        print(f"[ERROR] Exception in recognize_face: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Internal server error: {str(e)}")