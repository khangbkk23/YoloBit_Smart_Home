import os
import cv2
import glob
import math
import numpy as np
import shutil
import torch
from facenet_pytorch import MTCNN

device = 'cuda' if torch.cuda.is_available() else 'cpu'

shared_mtcnn = MTCNN(image_size=160, margin=20, keep_all=True, device=device)

def get_video_paths(src_dir, class_name, split=None):
    class_dir = os.path.join(src_dir, class_name)
    if split:
        split_dir = os.path.join(class_dir, split)
        if os.path.exists(split_dir):
            return glob.glob(os.path.join(split_dir, "*.mp4"))
    return glob.glob(os.path.join(class_dir, "*.mp4"))

def prepare_output_dirs(out_dir, classes):
    for split in ["train", "test"]: 
        for cls in classes:
            path = os.path.join(out_dir, split, cls)
            if os.path.exists(path):
                shutil.rmtree(path)
            os.makedirs(path, exist_ok=True)

def extract_frames(video_paths, out_dir, target_count, img_size=160):
    if not video_paths or target_count <= 0:
        return

    shared_mtcnn.image_size = img_size

    video_info = []
    total_frames = 0
    for path in video_paths:
        cap = cv2.VideoCapture(path)
        if cap.isOpened():
            f_count = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
            if f_count > 0:
                video_info.append({"path": path, "frame_count": f_count})
                total_frames += f_count
        cap.release()

    if total_frames == 0:
        return

    extracted_count = 0

    for v_info in video_info:
        path = v_info["path"]
        f_count = v_info["frame_count"]
        
        ratio = f_count / total_frames
        frames_to_extract = math.ceil(target_count * ratio)
        frames_to_extract = min(frames_to_extract, target_count - extracted_count)
        
        if frames_to_extract <= 0:
            break

        buffer_multiplier = 2.0 
        num_samples = min(f_count, int(frames_to_extract * buffer_multiplier))
        
        frame_indices = np.linspace(0, f_count - 1, num_samples, dtype=int)

        cap = cv2.VideoCapture(path)
        count_this_video = 0

        for frame_idx in frame_indices:
            cap.set(cv2.CAP_PROP_POS_FRAMES, frame_idx)
            ret, frame = cap.read()
            
            if not ret:
                continue

            rgb = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
            
            boxes, probs = shared_mtcnn.detect(rgb)

            if boxes is None:
                continue

            valid_idx = np.where(probs >= 0.9)[0]
            if len(valid_idx) == 0:
                continue
            
            boxes = boxes[valid_idx]

            areas = (boxes[:, 2] - boxes[:, 0]) * (boxes[:, 3] - boxes[:, 1])
            largest_face_idx = np.argmax(areas)
            best_box = boxes[largest_face_idx]

            x1, y1, x2, y2 = [int(b) for b in best_box]
            x1, y1 = max(0, x1), max(0, y1)
            x2, y2 = min(frame.shape[1], x2), min(frame.shape[0], y2)

            face = frame[y1:y2, x1:x2]
            if face.size == 0 or face.shape[0] < 20 or face.shape[1] < 20: 
                continue

            face = cv2.resize(face, (img_size, img_size))

            out_path = os.path.join(out_dir, f"img_{extracted_count:05d}.jpg")
            cv2.imwrite(out_path, face)

            extracted_count += 1
            count_this_video += 1

            if count_this_video >= frames_to_extract or extracted_count >= target_count:
                break

        cap.release()

def process_all_data(cfg):
    src_data = cfg['data']['src_dir']
    out_data = cfg['data']['out_dir']
    classes = cfg['data']['classes']
    img_size = cfg['data'].get('img_size', 160)

    for cls in classes:
        train_videos = get_video_paths(src_data, cls, "train")
        if train_videos:
            extract_frames(train_videos, os.path.join(out_data, "train", cls), cfg['data']['train_count'], img_size)

        test_videos = get_video_paths(src_data, cls, "test")
        if test_videos:
            extract_frames(test_videos, os.path.join(out_data, "test", cls), cfg['data']['test_count'], img_size)