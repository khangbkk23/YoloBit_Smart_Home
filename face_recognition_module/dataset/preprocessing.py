import os
import cv2
import glob
import random
import math

def get_video_paths(src_dir, class_name, split):
    return glob.glob(os.path.join(src_dir, class_name, split, "0_raw_videos", "*.mp4"))

def extract_frames(video_paths, out_dir, target_count, img_size=(224, 224)):
    os.makedirs(out_dir, exist_ok=True)
    if not video_paths:
        return

    video_frame_counts = []
    for path in video_paths:
        cap = cv2.VideoCapture(path)
        if cap.isOpened():
            video_frame_counts.append(int(cap.get(cv2.CAP_PROP_FRAME_COUNT)))
        else:
            video_frame_counts.append(0)
        cap.release()

    total_frames = sum(video_frame_counts)
    if total_frames == 0:
        return

    extracted_count = 0

    for path, frames_in_video in zip(video_paths, video_frame_counts):
        if frames_in_video == 0:
            continue

        ratio = frames_in_video / total_frames
        frames_to_extract = math.ceil(target_count * ratio)
        frames_to_extract = min(frames_to_extract, target_count - extracted_count)

        if frames_to_extract <= 0:
            break

        step = max(1, frames_in_video // frames_to_extract)

        cap = cv2.VideoCapture(path)
        frame_idx = 0
        count_this_video = 0

        while True:
            ret, frame = cap.read()
            if not ret or count_this_video >= frames_to_extract:
                break

            if frame_idx % step == 0 and extracted_count < target_count:
                frame = cv2.resize(frame, img_size)
                out_path = os.path.join(out_dir, f"img_{extracted_count:05d}.jpg")
                cv2.imwrite(out_path, frame)

                extracted_count += 1
                count_this_video += 1

            frame_idx += 1

        cap.release()

def process_all_data(cfg):
    src_data = cfg['data']['src_dir']
    out_data = cfg['data']['out_dir']
    classes = cfg['data']['classes']
    img_size = (cfg['data']['img_size'], cfg['data']['img_size'])
    val_ratio = cfg['data'].get('val_ratio', 0.15)

    for cls in classes:
        train_videos = get_video_paths(src_data, cls, "train")
        if not train_videos:
            continue

        random.shuffle(train_videos)
        n_val = max(1, round(len(train_videos) * val_ratio))
        val_videos = train_videos[:n_val]
        train_videos = train_videos[n_val:]

        extract_frames(train_videos, os.path.join(out_data, "train", cls), cfg['data']['train_count'], img_size)
        extract_frames(val_videos, os.path.join(out_data, "val", cls), cfg['data']['val_count'], img_size)

        test_videos = get_video_paths(src_data, cls, "test")
        if test_videos:
            extract_frames(test_videos, os.path.join(out_data, "test", cls), cfg['data']['test_count'], img_size)