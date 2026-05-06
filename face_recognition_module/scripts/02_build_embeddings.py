# scripts/02_build_embeddings.py
import os
import sys
import json
import numpy as np
import torch
from tqdm import tqdm
from PIL import Image
from torchvision import transforms

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))

from conf.config import load_config
from models.facenet_embedding import FaceNetEmbedding

def remove_outliers(embeddings, threshold=0.5):
    # L2 Norm & Centroid
    centroid = embeddings.mean(axis=0)
    centroid = centroid / (np.linalg.norm(centroid) + 1e-9)

    # Vectorize Cosine Similarity
    sims = embeddings @ centroid
    filtered = embeddings[sims >= threshold]

    if len(filtered) < 5:
        return embeddings
    return filtered

def build_database(cfg):
    data_dir = cfg['data']['out_dir']
    classes = cfg['data']['classes']
    img_size = cfg['data']['img_size']
    
    save_dir = cfg['model']['save_dir']
    os.makedirs(save_dir, exist_ok=True)
    save_path = os.path.join(save_dir, "embeddings.json")

    device = "cuda" if torch.cuda.is_available() else "cpu"

    model = FaceNetEmbedding(
        pretrained=True,
        normalize=cfg['embedding']['normalize']
    ).eval().to(device)

    transform = transforms.Compose([
        transforms.Resize((img_size, img_size)),
        transforms.ToTensor(),
        transforms.Normalize(mean=[0.5, 0.5, 0.5], std=[0.5, 0.5, 0.5])
    ])

    strategy = cfg['embedding']['strategy']
    
    max_per_class = cfg['embedding'].get('max_embeddings_per_class', 200)

    database = {}

    print(f"Extracting features on device: {device.upper()}")

    with torch.no_grad():
        for cls in classes:
            cls_path = os.path.join(data_dir, "train", cls)

            if not os.path.exists(cls_path):
                continue

            img_paths = [os.path.join(cls_path, f) for f in os.listdir(cls_path) if f.endswith(".jpg")]

            if len(img_paths) == 0:
                print(f"WARNING: {cls} has 0 images")
                continue

            if len(img_paths) > max_per_class:
                img_paths = np.random.choice(img_paths, max_per_class, replace=False).tolist()

            print(f"Processing {cls}: {len(img_paths)} images")
            embeddings = []

            for img_path in tqdm(img_paths, desc=cls):
                try:
                    img = Image.open(img_path).convert("RGB")
                    
                    # Apply transform dimension: [1, C, H, W]
                    face_tensor = transform(img).unsqueeze(0).to(device)
                    
                    # Forward pass
                    emb = model(face_tensor).cpu().numpy()[0]
                    
                    if np.linalg.norm(emb) < 1e-6:
                        continue
                        
                    embeddings.append(emb)

                except Exception as e:
                    print(f"Error processing {img_path}: {e}")

            if len(embeddings) == 0:
                continue

            embeddings = np.array(embeddings)
            embeddings = remove_outliers(embeddings, threshold=0.5)

            if strategy == "centroid":
                centroid = embeddings.mean(axis=0)
                centroid = centroid / (np.linalg.norm(centroid) + 1e-9)
                database[cls] = centroid.tolist()
            elif strategy == "all":
                database[cls] = embeddings.tolist()
            else:
                raise ValueError(f"Unknown strategy: {strategy}")

    with open(save_path, "w") as f:
        json.dump(database, f, indent=2)

    print(f"\n[DONE] Saved embeddings to {save_path}")

def main():
    cfg = load_config("conf/config.yaml")
    build_database(cfg)

if __name__ == "__main__":
    main()