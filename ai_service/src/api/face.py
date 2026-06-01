from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi import Form
from typing import List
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

@router.post("/register")
async def register_new_face(
    full_name: str = Form(..., description="full_name of new user"),
    files: List[UploadFile] = File(..., description="Image lists")
):
    if face_service is None:
        raise HTTPException(status_code=503, detail="AI Service is currently unavailable.")

    if not files:
        raise HTTPException(status_code=400, detail="Must provide at least 1 image.")

    images_bytes = []
    for file in files:
        if file.content_type.startswith("image/"):
            contents = await file.read()
            images_bytes.append(contents)

    if not images_bytes:
        raise HTTPException(status_code=400, detail="Invalid file formats.")

    try:
        result = face_service.register(full_name, images_bytes)
        
        if result["status"] == "error":
            raise HTTPException(status_code=400, detail=result["message"])
            
        return result
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal registration error: {str(e)}")
