# ai_service/src/services/speaker_recognition.py

import os
import io
import json
import glob
import shutil
import numpy as np
import torch
import librosa
from pydub import AudioSegment
from rapidfuzz import process, fuzz

# Tự động tìm ffmpeg nếu chưa có trong PATH (Windows + WinGet)
if shutil.which("ffmpeg") is None:
    winget_pattern = os.path.join(
        os.path.expanduser("~"),
        "AppData", "Local", "Microsoft", "WinGet", "Packages",
        "Gyan.FFmpeg*", "ffmpeg-*", "bin"
    )
    matches = glob.glob(winget_pattern)
    if matches:
        ffmpeg_bin = matches[0]
        os.environ["PATH"] = ffmpeg_bin + os.pathsep + os.environ.get("PATH", "")
        # Set trực tiếp cho pydub (không phụ thuộc PATH)
        AudioSegment.converter = os.path.join(ffmpeg_bin, "ffmpeg.exe")
        AudioSegment.ffprobe = os.path.join(ffmpeg_bin, "ffprobe.exe")
        print(f"[ffmpeg] Auto-configured from: {ffmpeg_bin}")
    else:
        print("[ffmpeg] WARNING: ffmpeg not found! Audio conversion will fail.")




# Use relative path from ai_service directory
SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..', '..'))
SPEAKER_MODULE_DIR = os.path.join(PROJECT_ROOT, 'speech_recognition_module', 'checkpoint')

MODEL_PATH         = os.getenv("SPEAKER_MODEL_PATH", os.path.join(SPEAKER_MODULE_DIR, "speaker_encoder.pt"))
DB_PATH            = os.getenv("SPEAKER_DB_PATH",    os.path.join(SPEAKER_MODULE_DIR, "embeddings.json"))

SAMPLE_RATE       = 16_000
MIN_DURATION      = 1.0
MAX_DURATION      = 10.0
VERIFY_THRESHOLD  = 0.15
COMMAND_THRESHOLD = 70

COMMAND_MAP: dict[str, str] = {
    # ── Đèn bật/tắt ──────────────────────────────────────────
    "bật đèn":          "TURN_ON_LIGHT",
    "mở đèn":           "TURN_ON_LIGHT",
    "tắt đèn":          "TURN_OFF_LIGHT",

    # ── Đèn màu (nói tên màu tiếng Anh) ─────────────────────
    "red":              "LIGHT_RED",
    "blue":             "LIGHT_BLUE",
    "green":            "LIGHT_GREEN",
    "yellow":           "LIGHT_YELLOW",

    # ── Quạt bật/tắt ─────────────────────────────────────────
    "bật quạt":         "TURN_ON_FAN",
    "mở quạt":          "TURN_ON_FAN",
    "tắt quạt":         "TURN_OFF_FAN",

    # ── Quạt tốc độ — chỉ nhận "thấp/cao", còn lại = normal ─
    "quạt thấp":        "FAN_LOW",
    "mức thấp":         "FAN_LOW",
    "tốc độ thấp":      "FAN_LOW",
    "quạt cao":         "FAN_HIGH",
    "mức cao":          "FAN_HIGH",
    "tốc độ cao":       "FAN_HIGH",

    # ── Cửa ──────────────────────────────────────────────────
    "mở cửa":           "OPEN_DOOR",
    "đóng cửa":         "CLOSE_DOOR",
    "khóa cửa":         "CLOSE_DOOR",
}


class SpeakerRecognitionService:
    def __init__(self):
        # Load TorchScript model
        print(f"[speaker] Loading TorchScript from {MODEL_PATH}...")
        self._model = torch.jit.load(MODEL_PATH, map_location="cpu")
        self._model.eval()
        print("[speaker] Loaded successfully.")

        # Load Whisper
        whisper_model_name = os.getenv("WHISPER_MODEL", "small")
        print(f"[whisper] Loading '{whisper_model_name}'...")
        import whisper
        self._whisper = whisper.load_model(whisper_model_name)
        print("[whisper] Loaded successfully.")

        # Load embedding database
        self._db = self._load_db()
        print(f"[db] Loaded {len(self._db)} speakers from {DB_PATH}")

    # ── Database ────────────────────────────────────────────

    def _load_db(self) -> dict[str, np.ndarray]:
        if not os.path.exists(DB_PATH):
            return {}
        with open(DB_PATH, "r", encoding="utf-8") as f:
            raw = json.load(f)
        return {k: np.array(v, dtype=np.float32) for k, v in raw.items()}

    def _save_db(self):
        os.makedirs(os.path.dirname(DB_PATH), exist_ok=True)
        with open(DB_PATH, "w", encoding="utf-8") as f:
            json.dump({k: v.tolist() for k, v in self._db.items()}, f, ensure_ascii=False, indent=2)

    def reload_db(self):
        """Gọi khi DB được cập nhật từ bên ngoài (VD: enroll qua API khác)."""
        self._db = self._load_db()

    # ── Audio utils ─────────────────────────────────────────

    def _to_wav_bytes(self, raw: bytes) -> bytes:
        seg = AudioSegment.from_file(io.BytesIO(raw)).set_frame_rate(16000).set_channels(1)
        buf = io.BytesIO()
        seg.export(buf, format="wav")
        return buf.getvalue()

    def _preprocess(self, wav_bytes: bytes) -> np.ndarray:
        y, _ = librosa.load(io.BytesIO(wav_bytes), sr=SAMPLE_RATE, mono=True)
        max_s = int(MAX_DURATION * SAMPLE_RATE)
        min_s = int(MIN_DURATION * SAMPLE_RATE)
        if len(y) > max_s:
            y = y[:max_s]
        if len(y) < min_s:
            raise ValueError(f"Audio quá ngắn ({len(y)/SAMPLE_RATE:.2f}s < {MIN_DURATION}s)")
        return y.astype(np.float32)

    def _extract_embedding(self, y: np.ndarray) -> np.ndarray:
        with torch.no_grad():
            emb = self._model(torch.from_numpy(y).unsqueeze(0)).squeeze().numpy()
        norm = np.linalg.norm(emb)
        return (emb / norm).astype(np.float32) if norm > 0 else emb.astype(np.float32)

    def _transcribe(self, wav_bytes: bytes) -> str:
        import soundfile as sf
        data, _ = sf.read(io.BytesIO(wav_bytes), dtype="float32")
        result = self._whisper.transcribe(
            data,
            language="vi",
            fp16=False,
            initial_prompt="Bật đèn, tắt đèn, red, blue, green, yellow, bật quạt, tắt quạt, mức thấp, mức cao, mở cửa, đóng cửa.",
            temperature=0.0,
            condition_on_previous_text=False,
        )
        return result["text"].strip()

    def _classify_command(self, text: str) -> dict | None:
        """Lấy lệnh đầu tiên khớp trong transcript."""
        import re
        parts = re.split(r'[,،]|\bvà\b|\brồi\b|\bsau đó\b', text.lower())
        parts = [p.strip() for p in parts if p.strip()]

        for part in parts:
            res = process.extractOne(part, COMMAND_MAP.keys(), scorer=fuzz.token_sort_ratio)
            if res and res[1] >= COMMAND_THRESHOLD:
                key, score, _ = res
                command = COMMAND_MAP[key]
                # Nếu là TURN_ON_FAN mà không có từ "thấp"/"cao" → mặc định FAN_NORMAL
                if command == "TURN_ON_FAN":
                    t = text.lower()
                    if "thấp" in t or "low" in t or "chậm" in t:
                        command = "FAN_LOW"
                    elif "cao" in t or "high" in t or "nhanh" in t or "mạnh" in t:
                        command = "FAN_HIGH"
                    else:
                        command = "FAN_NORMAL"
                return {"command": command, "matched": key, "score": float(score)}
        return None

    # ── Public API ───────────────────────────────────────────

    def enroll(self, speaker_id: str, audio_bytes: bytes) -> dict:
        """
        Enroll hoặc cập nhật voiceprint cho 1 speaker.
        Trả về: { "status", "speaker_id", "message" }
        """
        wav_bytes = self._to_wav_bytes(audio_bytes)
        y         = self._preprocess(wav_bytes)
        emb       = self._extract_embedding(y)

        if speaker_id in self._db:
            # Online averaging — cộng dồn embedding
            merged       = (self._db[speaker_id] + emb) / 2
            norm         = np.linalg.norm(merged)
            self._db[speaker_id] = (merged / norm).astype(np.float32)
            msg = f"Đã cập nhật voiceprint cho '{speaker_id}'."
        else:
            self._db[speaker_id] = emb
            msg = f"Đã enroll '{speaker_id}' thành công."

        self._save_db()
        return {"status": "enrolled", "speaker_id": speaker_id, "message": msg}

    def verify(self, audio_bytes: bytes, threshold: float = VERIFY_THRESHOLD) -> dict:
        """
        Chỉ xác thực giọng nói — không nhận lệnh.
        Trả về: { "verified", "speaker_id", "score", "all_scores" }
        """
        if not self._db:
            raise ValueError("Chưa có speaker nào được enroll.")

        wav_bytes = self._to_wav_bytes(audio_bytes)
        y         = self._preprocess(wav_bytes)
        live_emb  = self._extract_embedding(y)

        scores = sorted(
            [(sid, float(np.dot(live_emb, vp))) for sid, vp in self._db.items()],
            key=lambda x: x[1], reverse=True,
        )
        best_id, best_score = scores[0]
        verified = best_score >= threshold

        return {
            "verified":   verified,
            "speaker_id": best_id if verified else None,
            "score":      round(best_score, 4),
            "threshold":  threshold,
            "all_scores": [{"speaker_id": s, "score": round(sc, 4)} for s, sc in scores],
        }

    def pipeline(self, audio_bytes: bytes, threshold: float = VERIFY_THRESHOLD) -> dict:
        """
        Pipeline đầy đủ: xác thực giọng (WHO) + nhận lệnh (WHAT).
        Trả về: { "authorized", "speaker_id", "speaker_score",
                  "transcript", "command", "matched_phrase", "command_score" }
        """
        if not self._db:
            raise ValueError("Chưa có speaker nào được enroll.")

        wav_bytes = self._to_wav_bytes(audio_bytes)
        y         = self._preprocess(wav_bytes)
        live_emb  = self._extract_embedding(y)

        # WHO
        scores            = [(sid, float(np.dot(live_emb, vp))) for sid, vp in self._db.items()]
        best_id, best_score = max(scores, key=lambda x: x[1])
        authorized        = best_score >= threshold

        if not authorized:
            return {
                "authorized":    False,
                "speaker_id":    None,
                "speaker_score": round(best_score, 4),
                "transcript":    None,
                "command":       None,
                "matched_phrase": None,
                "command_score": 0.0,
            }

        # WHAT
        transcript = self._transcribe(wav_bytes)
        cmd        = self._classify_command(transcript)

        return {
            "authorized":    True,
            "speaker_id":    best_id,
            "speaker_score": round(best_score, 4),
            "transcript":    transcript,
            "command":       cmd["command"]  if cmd else None,
            "matched_phrase": cmd["matched"] if cmd else None,
            "command_score": round(cmd["score"], 1) if cmd else 0.0,
        }

    def list_speakers(self) -> list[str]:
        return sorted(self._db.keys())

    def delete_speaker(self, speaker_id: str) -> bool:
        if speaker_id not in self._db:
            return False
        del self._db[speaker_id]
        self._save_db()
        return True