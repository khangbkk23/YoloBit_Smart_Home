import os
import cv2
import glob
import random

SRC_VIDEO_DIR = "data/Bao/train"
OUT_DIR = "data/processed_images"

IMG_SIZE = 160

TRAIN_COUNT = 150
VAL_COUNT = 30
TEST_COUNT = 75
TOTAL_REQUIRED = TRAIN_COUNT + VAL_COUNT + TEST_COUNT

TARGET_FRAMES = 120
STRIDE_MULTIPLIER = 2


def ensure_dirs():
    for split in ["train", "val", "test"]:
        os.makedirs(os.path.join(OUT_DIR, split, "Bao"), exist_ok=True)


def augment_image(img):
    return [
        img,
        cv2.convertScaleAbs(img, alpha=1.1, beta=10),
        cv2.flip(img, 1),
    ]


def extract_frames_from_videos():
    video_paths = glob.glob(os.path.join(SRC_VIDEO_DIR, "*.mp4"))
    all_frames = []

    for path in video_paths:
        cap = cv2.VideoCapture(path)
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))

        if total_frames == 0:
            cap.release()
            continue

        step = max(1, total_frames // (TARGET_FRAMES * STRIDE_MULTIPLIER))
        offset = random.randint(0, step)

        frame_idx = 0
        extracted = 0

        while True:
            ret, frame = cap.read()
            if not ret:
                break

            if (frame_idx + offset) % step == 0:
                frame = cv2.resize(frame, (IMG_SIZE, IMG_SIZE))

                for aug in augment_image(frame):
                    all_frames.append(aug)

                extracted += 1

            frame_idx += 1

        cap.release()
        print(f"[{path}] extracted base frames: {extracted}")

    random.shuffle(all_frames)

    if len(all_frames) > TOTAL_REQUIRED:
        all_frames = random.sample(all_frames, TOTAL_REQUIRED)

    print(f"Final total frames: {len(all_frames)}")
    return all_frames


def split_and_save(frames):
    if len(frames) < TOTAL_REQUIRED:
        raise ValueError(
            f"Not enough images. Need {TOTAL_REQUIRED}, got {len(frames)}"
        )

    train_imgs = frames[:TRAIN_COUNT]
    val_imgs = frames[TRAIN_COUNT:TRAIN_COUNT + VAL_COUNT]
    test_imgs = frames[TRAIN_COUNT + VAL_COUNT:TOTAL_REQUIRED]

    splits = {
        "train": train_imgs,
        "val": val_imgs,
        "test": test_imgs
    }

    for split, imgs in splits.items():
        out_dir = os.path.join(OUT_DIR, split, "Bao")

        # clear old files
        for old_file in glob.glob(os.path.join(out_dir, "*.jpg")):
            os.remove(old_file)

        for i, img in enumerate(imgs):
            path = os.path.join(out_dir, f"img_{i:05d}.jpg")
            cv2.imwrite(path, img)

        print(f"{split}: {len(imgs)} images")


def main():
    ensure_dirs()

    frames = extract_frames_from_videos()

    if len(frames) == 0:
        print("No frames extracted!")
        return

    split_and_save(frames)


if __name__ == "__main__":
    main()