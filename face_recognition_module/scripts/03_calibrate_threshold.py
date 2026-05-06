import os
import sys
import json
import numpy as np
from tqdm import tqdm
from PIL import Image
import torch
from torchvision import transforms

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from conf.config import load_config
from models.facenet_embedding import FaceNetEmbedding

def get_transform(img_size):
    return transforms.Compose([
        transforms.Resize((img_size, img_size)),
        transforms.ToTensor(),
        transforms.Normalize(
            mean=[0.485, 0.456, 0.406],
            std=[0.229, 0.224, 0.225]
        )
    ])

def cosine_similarity(a, b):
    return np.dot(a, b) / (np.linalg.norm(a) * np.linalg.norm(b))

def load_database(path):
    with open(path, "r") as f:
        db = json.load(f)

    for k in db:
        db[k] = np.array(db[k])

    return db

def compute_embedding(model, img, device):
    with torch.no_grad():
        emb = model(img.to(device))
    return emb.cpu().numpy()[0]

def predict(embedding, database, threshold):
    best_class = "Unknown"
    best_score = -1

    for cls, db_emb in database.items():
        if db_emb.ndim == 1:
            score = cosine_similarity(embedding, db_emb)
        else:
            scores = [cosine_similarity(embedding, e) for e in db_emb]
            score = max(scores)

        if score > best_score:
            best_score = score
            best_class = cls

    if best_score < threshold:
        return "Unknown", best_score

    return best_class, best_score

def evaluate(cfg, threshold, model, transform, device, database):
    data_dir = cfg['data']['out_dir']
    classes = cfg['data']['classes']

    correct = 0
    total = 0

    for cls in classes:
        cls_path = os.path.join(data_dir, "val", cls)

        if not os.path.exists(cls_path):
            continue

        img_paths = [
            os.path.join(cls_path, f)
            for f in os.listdir(cls_path)
            if f.endswith(".jpg")
        ]

        for img_path in img_paths:
            try:
                img = Image.open(img_path).convert("RGB")
                img = transform(img).unsqueeze(0)

                emb = compute_embedding(model, img, device)

                pred, _ = predict(emb, database, threshold)

                if pred == cls:
                    correct += 1

                total += 1

            except:
                continue

    if total == 0:
        return 0.0

    return correct / total

def main():
    cfg = load_config("conf/config.yaml")

    device = "cuda" if torch.cuda.is_available() else "cpu"

    model = FaceNetEmbedding(
        pretrained=True,
        normalize=cfg['embedding']['normalize']
    ).eval().to(device)

    transform = get_transform(cfg['data']['img_size'])

    db_path = os.path.join(cfg['model']['save_dir'], "embeddings.json")
    database = load_database(db_path)

    thresholds = np.arange(0.3, 0.9, 0.05)

    best_threshold = None
    best_acc = 0

    print("\nCalibrating threshold...\n")

    for t in thresholds:
        acc = evaluate(cfg, t, model, transform, device, database)
        print(f"Threshold {t:.2f} -> Acc: {acc:.4f}")

        if acc > best_acc:
            best_acc = acc
            best_threshold = t

    print("\nBest threshold:")
    print(f"Threshold = {best_threshold:.2f}, Accuracy = {best_acc:.4f}")

    cfg['inference']['threshold'] = float(best_threshold)

    with open("conf/config.yaml", "w") as f:
        import yaml
        yaml.dump(cfg, f)

    print("\nUpdated config.yaml with best threshold")

if __name__ == "__main__":
    main()