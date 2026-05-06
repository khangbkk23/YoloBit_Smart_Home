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

def get_transform(img_size):
    return transforms.Compose([
        transforms.Resize((img_size, img_size)),
        transforms.ToTensor(),
        transforms.Normalize(
            mean=[0.485, 0.456, 0.406],
            std=[0.229, 0.224, 0.225]
        )
    ])

def compute_embedding(model, img, device):
    with torch.no_grad():
        emb = model(img.to(device))
    return emb.cpu().numpy()[0]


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

    transform = get_transform(img_size)

    strategy = cfg['embedding']['strategy']
    max_per_class = cfg['embedding']['max_embeddings_per_class']

    database = {}

    for cls in classes:
        cls_path = os.path.join(data_dir, "train", cls)

        if not os.path.exists(cls_path):
            continue

        img_paths = [
            os.path.join(cls_path, f)
            for f in os.listdir(cls_path)
            if f.endswith(".jpg")
        ]

        if len(img_paths) == 0:
            print(f"WARNING: {cls} has 0 images")
            continue

        # limit embeddings
        if len(img_paths) > max_per_class:
            img_paths = np.random.choice(img_paths, max_per_class, replace=False)

        print(f"Processing {cls}: {len(img_paths)} images")

        embeddings = []

        for img_path in tqdm(img_paths):
            try:
                img = Image.open(img_path).convert("RGB")
                img = transform(img).unsqueeze(0)

                emb = compute_embedding(model, img, device)
                embeddings.append(emb)

            except Exception as e:
                print(f"Error: {img_path}", e)

        embeddings = np.array(embeddings)

        if strategy == "centroid":
            centroid = embeddings.mean(axis=0)
            centroid = centroid / np.linalg.norm(centroid)
            database[cls] = centroid.tolist()

        elif strategy == "all":
            database[cls] = embeddings.tolist()

        else:
            raise ValueError(f"Unknown strategy: {strategy}")

    with open(save_path, "w") as f:
        json.dump(database, f, indent=2)

    print(f"\nSaved embeddings to {save_path}")


def main():
    cfg = load_config("conf/config.yaml")
    build_database(cfg)


if __name__ == "__main__":
    main()