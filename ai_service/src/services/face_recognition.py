# ai_service/src/services/face_recognition.py
import os
import sys
import json
import numpy as np
import torch
import cv2
from PIL import Image
from torchvision import transforms
from facenet_pytorch import MTCNN

CURRENT_DIR = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.abspath(os.path.join(CURRENT_DIR, "../../.."))
FACE_MODULE_DIR = os.path.join(PROJECT_ROOT, "face_recognition_module")

if FACE_MODULE_DIR not in sys.path:
    sys.path.append(FACE_MODULE_DIR)

from conf.config import load_config
from models.facenet_embedding import FaceNetEmbedding

class FaceRecognitionService:
    def __init__(self):
        config_path = os.path.join(FACE_MODULE_DIR, "conf/config.yaml")
        self.cfg = load_config(config_path)
        
        self.device = "cuda" if torch.cuda.is_available() else "cpu"
        
        # Load database
        emb_path = os.path.join(FACE_MODULE_DIR, self.cfg['model']['save_dir'], "embeddings.json")
        with open(emb_path, "r") as f:
            self.database = json.load(f)
            
        for k in self.database:
            self.database[k] = np.array(self.database[k], dtype=np.float32).flatten()
            
        # Load model
        self.model = FaceNetEmbedding(
            pretrained=True,
            normalize=self.cfg['embedding']['normalize']
        ).eval().to(self.device)
        
        self.img_size = self.cfg['data']['img_size']
        self.threshold = 0.75
        
        self.mtcnn = MTCNN(
            image_size=self.img_size,
            margin=20,
            keep_all=True,
            device=self.device
        )
        
        self.transform = transforms.Compose([
            transforms.Resize((self.img_size, self.img_size)),
            transforms.ToTensor(),
            transforms.Normalize(mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5])
        ])

    def predict(self, image_bytes: bytes) -> dict:
        np_arr = np.frombuffer(image_bytes, np.uint8)
        image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
        
        if image is None:
            return {"status": "error", "message": "Invalid image payload"}

        # Resize
        h, w = image.shape[:2]
        scale = 480 / max(w, h)
        if scale < 1:
            image = cv2.resize(image, (int(w * scale), int(h * scale)))
            
        rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
        pil_image = Image.fromarray(rgb_image)
        
        boxes, probs = self.mtcnn.detect(rgb_image)
        
        if boxes is None:
            return {"status": "success", "faces": []}
            
        results = []
        
        for box, prob in zip(boxes, probs):
            if prob < 0.9:
                continue
                
            x1, y1, x2, y2 = [int(b) for b in box]
            
            # Boundary checks
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(image.shape[1], x2), min(image.shape[0], y2)
            
            if x2 - x1 < 20 or y2 - y1 < 20:
                continue
                
            face_crop = pil_image.crop((x1, y1, x2, y2))
            face_tensor = self.transform(face_crop).unsqueeze(0).to(self.device)
            
            with torch.no_grad():
                emb = self.model(face_tensor).cpu().numpy()[0]
                
            best_cls = "Unknown"
            best_score = -1.0
            
            # Cosine similarity
            for cls, db_emb in self.database.items():
                score = float(np.dot(emb, db_emb))
                if score > best_score:
                    best_score = score
                    best_cls = cls
                    
            if best_score < self.threshold:
                best_cls = "Unknown"
                
            results.append({
                "name": best_cls,
                "score": round(best_score, 4),
                "box": [x1, y1, x2, y2]
            })
            
        return {"status": "success", "faces": results}
        
    def register(self, full_name: str, images_bytes: list) -> dict:
        if not images_bytes:
            return {"status": "error", "message": "No images provided"}

        embeddings = []
        
        for img_bytes in images_bytes:
            np_arr = np.frombuffer(img_bytes, np.uint8)
            image = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
            
            if image is None:
                continue
                
            rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)
            pil_image = Image.fromarray(rgb_image)
            
            boxes, probs = self.mtcnn.detect(rgb_image)
            
            if boxes is None:
                continue

            # Checking only one unique face are in frame
            valid_boxes = [b for b, p in zip(boxes, probs) if p >= 0.9]
            if len(valid_boxes) != 1:
                continue
                
            box = valid_boxes[0]
            x1, y1, x2, y2 = [int(b) for b in box]
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(image.shape[1], x2), min(image.shape[0], y2)
            
            if x2 - x1 < 20 or y2 - y1 < 20:
                continue
                
            face_crop = pil_image.crop((x1, y1, x2, y2))
            face_tensor = self.transform(face_crop).unsqueeze(0).to(self.device)
            
            with torch.no_grad():
                emb = self.model(face_tensor).cpu().numpy()[0]
            
            if np.linalg.norm(emb) > 1e-6:
                embeddings.append(emb)

        if len(embeddings) == 0:
            return {"status": "error", "message": "Failed to detect a valid face in the provided images."}

        embeddings = np.array(embeddings)
        centroid = embeddings.mean(axis=0)
        centroid = centroid / (np.linalg.norm(centroid) + 1e-9)
        best_match_name = None
        best_match_score = -1.0

        for existing_name, existing_emb in self.database.items():
            if existing_name == full_name:
                continue
                
            score = float(np.dot(centroid, existing_emb))
            if score > best_match_score:
                best_match_score = score
                best_match_name = existing_name

        if best_match_score >= self.threshold:
            return {
                "status": "error",
                "message": f"Khuôn mặt này đã được đăng ký trước đó cho: '{best_match_name}' (Độ tương đồng: {best_match_score:.2f}).",
                "processed_images": len(embeddings)
            }

        self.database[full_name] = centroid
        emb_path = os.path.join(FACE_MODULE_DIR, self.cfg['model']['save_dir'], "embeddings.json")
        
        serializable_db = {k: v.tolist() for k, v in self.database.items()}
        with open(emb_path, "w") as f:
            json.dump(serializable_db, f, indent=2)

        return {
            "status": "success", 
            "message": f"Successfully registered {full_name}",
            "processed_images": len(embeddings)
        }
