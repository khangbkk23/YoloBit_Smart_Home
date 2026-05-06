# scripts/04_inference.py
import os
import sys
import json
import numpy as np
import torch
import cv2
import gradio as gr
from PIL import Image
from torchvision import transforms
from facenet_pytorch import MTCNN

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from conf.config import load_config
from models.facenet_embedding import FaceNetEmbedding

cfg = load_config("conf/config.yaml")

EMB_PATH = os.path.join(cfg['model']['save_dir'], "embeddings.json")
THRESHOLD = cfg['inference']['threshold']
SMOOTH_ALPHA = cfg['inference']['temporal_smoothing']
DIST_TH = cfg['inference']['tracking_distance_threshold']
IMG_SIZE = cfg['data']['img_size']

device = "cuda" if torch.cuda.is_available() else "cpu"

with open(EMB_PATH, "r") as f:
    database = json.load(f)

for k in database:
    database[k] = np.array(database[k], dtype=np.float32).flatten()

model = FaceNetEmbedding(
    pretrained=True,
    normalize=cfg['embedding']['normalize']
).eval().to(device)

mtcnn = MTCNN(
    image_size=IMG_SIZE,
    margin=20,
    keep_all=True,
    device=device
)

transform = transforms.Compose([
    transforms.Resize((IMG_SIZE, IMG_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5])
])

prev_dict = {}

def match_id(box, prev):
    cx = (box[0] + box[2]) / 2
    cy = (box[1] + box[3]) / 2

    best = None
    best_d = DIST_TH

    for k, v in prev.items():
        bx = (v['box'][0] + v['box'][2]) / 2
        by = (v['box'][1] + v['box'][3]) / 2
        d = np.hypot(cx - bx, cy - by)

        if d < best_d:
            best_d = d
            best = k

    return best

def infer(image):
    global prev_dict

    if image is None:
        return None

    h, w = image.shape[:2]
    scale = 480 / max(w, h)
    if scale < 1:
        image = cv2.resize(image, (int(w * scale), int(h * scale)))

    rgb_image = cv2.cvtColor(image, cv2.COLOR_BGR2RGB)

    boxes, probs = mtcnn.detect(rgb_image)

    if boxes is None:
        prev_dict.clear()
        return image

    new_prev = {}
    pil_image = Image.fromarray(rgb_image)

    for box, prob in zip(boxes, probs):
        if prob < 0.9:
            continue
            
        x1, y1, x2, y2 = [int(b) for b in box]
        x1, y1 = max(0, x1), max(0, y1)
        x2, y2 = min(image.shape[1], x2), min(image.shape[0], y2)
        
        if x2 - x1 < 20 or y2 - y1 < 20:
            continue

        face_crop = pil_image.crop((x1, y1, x2, y2))
        face_tensor = transform(face_crop).unsqueeze(0).to(device)

        with torch.no_grad():
            emb = model(face_tensor).cpu().numpy()[0]

        best_cls = "Unknown"
        best_score = -1.0

        for cls, db_emb in database.items():
            score = float(np.dot(emb, db_emb))
            if score > best_score:
                best_score = score
                best_cls = cls

        if best_score < THRESHOLD:
            best_cls = "Unknown"

        fid = match_id((x1, y1, x2, y2), prev_dict)

        if fid and prev_dict[fid]['cls'] == best_cls:
            smooth = SMOOTH_ALPHA * prev_dict[fid]['score'] + (1 - SMOOTH_ALPHA) * best_score
        else:
            smooth = best_score
            fid = str(np.random.randint(1e9))

        new_prev[fid] = {
            'box': (x1, y1, x2, y2),
            'score': smooth,
            'cls': best_cls
        }

        color = (0, 0, 255) if best_cls != "Unknown" else (255, 0, 0)
        label = f"{best_cls} ({smooth:.2f})"
        font = cv2.FONT_HERSHEY_DUPLEX # Cleaner font resembling Arial

        cv2.rectangle(image, (x1, y1), (x2, y2), color, 2)
        (tw, th), _ = cv2.getTextSize(label, font, 0.6, 1)
        cv2.rectangle(image, (x1, y1 - th - 10), (x1 + tw, y1), color, -1)
        cv2.putText(image, label, (x1, y1 - 5), font, 0.6, (255, 255, 255), 1)

    prev_dict = new_prev
    return image

with gr.Blocks(title="Face Recognition") as demo:
    gr.Markdown("## Real-time Face Recognition")
    with gr.Row():
        cam = gr.Image(sources=["webcam"], streaming=True)
        out = gr.Image()

    cam.stream(fn=infer, inputs=cam, outputs=out)

if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=7860)