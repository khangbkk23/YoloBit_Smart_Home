import os
import cv2
import glob
import random
import numpy as np
import shutil
from facenet_pytorch import MTCNN
import torch

device = 'cuda' if torch.cuda.is_available() else 'cpu'

SRC_VIDEO_DIR = "data/Bao/train"
OUT_DIR = "data/processed_images"

IMG_SIZE = 160
TRAIN_COUNT = 150
VAL_COUNT = 30
TEST_COUNT = 75
TOTAL_REQUIRED = TRAIN_COUNT + VAL_COUNT + TEST_COUNT

mtcnn = MTCNN(image_size=IMG_SIZE, margin=20, device=device)


def ensure_dirs():
    for split in ["train", "val", "test"]:
        path = os.path.join(OUT_DIR, split, "Bao")
        if os.path.exists(path):
            shutil.rmtree(path)
        os.makedirs(path, exist_ok=True)


def augment(img):
    return [
        img,
        cv2.flip(img, 1),
        cv2.convertScaleAbs(img, alpha=1.1, beta=10)
    ]


def extract_faces():
    video_paths = glob.glob(os.path.join(SRC_VIDEO_DIR, "*.mp4"))
    frames = []

    for path in video_paths:
        cap = cv2.VideoCapture(path)
        frame_idx = 0

        while True:
            ret, frame = cap.read()
            if not ret:
                break

            if frame_idx % 5 != 0:
                frame_idx += 1
                continue

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            faces = mtcnn(rgb)

            if faces is None:
                frame_idx += 1
                continue

            if faces.ndim == 3:
                faces = faces.unsqueeze(0)

            for face in faces:
                face = (face.permute(1, 2, 0).cpu().numpy() * 255).astype(np.uint8)

                for aug_img in augment(face):
                    frames.append(aug_img)

            frame_idx += 1

        cap.release()

    random.shuffle(frames)

    if len(frames) > TOTAL_REQUIRED:
        frames = random.sample(frames, TOTAL_REQUIRED)

    return frames


def split_and_save(frames):
    train = frames[:TRAIN_COUNT]
    val = frames[TRAIN_COUNT:TRAIN_COUNT + VAL_COUNT]
    test = frames[TRAIN_COUNT + VAL_COUNT:TOTAL_REQUIRED]

    splits = {"train": train, "val": val, "test": test}

    for split, imgs in splits.items():
        out_dir = os.path.join(OUT_DIR, split, "Bao")

        for i, img in enumerate(imgs):
            cv2.imwrite(os.path.join(out_dir, f"img_{i:05d}.jpg"), img)

        print(split, len(imgs))


def main():
    ensure_dirs()
    frames = extract_faces()

    if len(frames) < TOTAL_REQUIRED:
        raise ValueError(f"Need {TOTAL_REQUIRED}, got {len(frames)}")

    split_and_save(frames)


if __name__ == "__main__":
    main()