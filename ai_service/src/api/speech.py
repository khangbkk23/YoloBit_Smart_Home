# ai_service/src/api/speaker_router.py

from fastapi import APIRouter, UploadFile, File, HTTPException, Query
from src.services.speech_recognition import SpeakerRecognitionService

router = APIRouter(prefix="/api/v1/speaker", tags=["Speaker Recognition"])

# Load service 1 lần lúc khởi động — giống face_recognition
try:
    speaker_service = SpeakerRecognitionService()
    print("[INFO] Speaker Recognition Service loaded successfully.")
except Exception as e:
    print(f"[ERROR] Failed to load Speaker Service: {e}")
    speaker_service = None


def _check_service():
    if speaker_service is None:
        raise HTTPException(status_code=503, detail="Speaker Service unavailable. Check model paths.")


def _check_audio(file: UploadFile):
    allowed = {"audio/wav", "audio/webm", "audio/mpeg", "audio/mp4", "audio/ogg", "audio/x-wav", "video/webm"}
    if file.content_type not in allowed:
        raise HTTPException(status_code=400, detail=f"File phải là audio. Nhận được: {file.content_type}")


# ── Enroll ───────────────────────────────────────────────────────

@router.post("/enroll")
async def enroll_speaker(
    speaker_id: str = Query(..., description="ID định danh speaker, VD: nguyen_van_a"),
    file: UploadFile = File(..., description="File audio WAV/WEBM/MP3"),
):
    """
    Đăng ký hoặc cập nhật voiceprint cho 1 speaker.
    Gọi nhiều lần với cùng speaker_id để cải thiện độ chính xác.
    """
    _check_service()
    _check_audio(file)

    try:
        contents = await file.read()
        result   = speaker_service.enroll(speaker_id, contents)
        return result
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


# ── Verify ───────────────────────────────────────────────────────

@router.post("/verify")
async def verify_speaker(
    file: UploadFile = File(..., description="File audio để xác thực"),
    threshold: float = Query(0.15, ge=0.0, le=1.0, description="Ngưỡng cosine similarity"),
):
    """
    Xác thực giọng nói — trả về người nói là ai và độ tin cậy.
    """
    _check_service()
    _check_audio(file)

    try:
        contents = await file.read()
        result   = speaker_service.verify(contents, threshold=threshold)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


# ── Pipeline (WHO + WHAT) ─────────────────────────────────────────

@router.post("/pipeline")
async def pipeline(
    file: UploadFile = File(..., description="File audio chứa câu lệnh"),
    threshold: float = Query(0.15, ge=0.0, le=1.0, description="Ngưỡng xác thực giọng"),
):
    """
    Pipeline đầy đủ:
    1. Xác thực giọng nói (WHO)
    2. Nhận diện câu lệnh qua Whisper + fuzzy matching (WHAT)

    Chỉ trả về command nếu giọng được xác thực.
    """
    _check_service()
    _check_audio(file)

    try:
        contents = await file.read()
        result   = speaker_service.pipeline(contents, threshold=threshold)
        return result
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Internal error: {str(e)}")


# ── Management ────────────────────────────────────────────────────

@router.get("/speakers")
async def list_speakers():
    """Liệt kê tất cả speakers đã enroll."""
    _check_service()
    return {"speakers": speaker_service.list_speakers()}


@router.delete("/speakers/{speaker_id}")
async def delete_speaker(speaker_id: str):
    """Xóa voiceprint của 1 speaker."""
    _check_service()
    ok = speaker_service.delete_speaker(speaker_id)
    if not ok:
        raise HTTPException(status_code=404, detail=f"Không tìm thấy speaker '{speaker_id}'")
    return {"deleted": speaker_id, "status": "ok"}


@router.post("/reload-db")
async def reload_db():
    """Reload database từ file — dùng khi DB được cập nhật từ service khác."""
    _check_service()
    speaker_service.reload_db()
    return {"status": "ok", "speakers": speaker_service.list_speakers()}