import os
import sys
import json
import numpy as np
import torch
import cv2
import onnxruntime as ort
import gradio as gr
from facenet_pytorch import MTCNN

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from conf.config import load_config
from models.facenet_embedding import FaceNetEmbedding

cfg = load_config("conf/config.yaml")

EMB_PATH = os.path.join(cfg['model']['save_dir'], "embeddings.json")
THRESHOLD = cfg['inference']['threshold']
SMOOTH_ALPHA = cfg['inference']['temporal_smoothing']

with open(EMB_PATH, "r") as f:
    database = json.load(f)

for k in database:
    database[k] = np.array(database[k], dtype=np.float32)

device = "cuda" if torch.cuda.is_available() else "cpu"

model = FaceNetEmbedding(
    pretrained=True,
    normalize=cfg['embedding']['normalize']
).eval().to(device)

mtcnn = MTCNN(keep_all=True, device=device)

prev_dict = {}

def preprocess(face, size):
    face = cv2.resize(face, (size, size))
    face = face.astype(np.float32) / 255.0
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    face = (face - mean) / std
    face = np.transpose(face, (2, 0, 1))
    return torch.tensor(face).unsqueeze(0)

def cosine(a, b):
    return float(np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b) + 1e-9))

def match_id(box, prev, dist_th=cfg['inference']['tracking_distance_threshold']):
    cx = (box[0] + box[2]) / 2
    cy = (box[1] + box[3]) / 2
    best = None
    best_d = dist_th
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

    boxes, _ = mtcnn.detect(image)

    if boxes is None:
        prev_dict.clear()
        return image

    new_prev = {}

    for box in boxes:
        x1, y1, x2, y2 = [int(b) for b in box]

        pad_x = int((x2 - x1) * 0.2)
        pad_y = int((y2 - y1) * 0.2)

        x1p = max(0, x1 - pad_x)
        y1p = max(0, y1 - pad_y)
        x2p = min(image.shape[1], x2 + pad_x)
        y2p = min(image.shape[0], y2 + pad_y)

        face = image[y1p:y2p, x1p:x2p]
        if face.size == 0:
            continue

        inp = preprocess(face, cfg['data']['img_size']).to(device)

        with torch.no_grad():
            emb = model(inp).cpu().numpy()[0]

        best_cls = "Unknown"
        best_score = -1

        for cls, db_emb in database.items():
            if db_emb.ndim == 1:
                score = cosine(emb, db_emb)
            else:
                score = max(cosine(emb, e) for e in db_emb)

            if score > best_score:
                best_score = score
                best_cls = cls

        if best_score < THRESHOLD:
            best_cls = "Unknown"

        fid = match_id((x1, y1, x2, y2), prev_dict)

        if fid:
            smooth = SMOOTH_ALPHA * prev_dict[fid]['score'] + (1 - SMOOTH_ALPHA) * best_score
        else:
            smooth = best_score
            fid = str(np.random.randint(1e9))

        new_prev[fid] = {
            'box': (x1, y1, x2, y2),
            'score': smooth
        }

        color = (0, 120, 255) if best_cls != "Unknown" else (255, 80, 80)

        label = f"{best_cls} {smooth:.2f}"

        cv2.rectangle(image, (x1, y1), (x2, y2), color, 2)
        (tw, th), _ = cv2.getTextSize(label, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)
        cv2.rectangle(image, (x1, y1 - th - 10), (x1 + tw, y1), color, -1)
        cv2.putText(image, label, (x1, y1 - 5), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255,255,255), 2)

    prev_dict = new_prev
    return image

with gr.Blocks() as demo:
    with gr.Row():
        cam = gr.Image(sources=["webcam"], type="numpy", streaming=True)
        out = gr.Image()

    cam.stream(fn=infer, inputs=cam, outputs=out, stream_every=0.1)

if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=7860)