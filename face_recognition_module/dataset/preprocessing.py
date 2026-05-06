import os
import cv2
import glob
import random
import math
import mediapipe as mp

def get_video_paths(src_dir, class_name, split=None):
    class_dir = os.path.join(src_dir, class_name)

    if split:
        split_dir = os.path.join(class_dir, split)
        if os.path.exists(split_dir):
            return glob.glob(os.path.join(split_dir, "*.mp4"))

    return glob.glob(os.path.join(class_dir, "*.mp4"))

def extract_frames(video_paths, out_dir, target_count, img_size=(160, 160)):
    os.makedirs(out_dir, exist_ok=True)
    if not video_paths:
        return

    # Initialize MediaPipe face detection
    mp_face_detection = mp.solutions.face_detection
    face_detection = mp_face_detection.FaceDetection(model_selection=1, min_detection_confidence=0.6)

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
                rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
                results = face_detection.process(rgb_frame)

                if results.detections:
                    detection = results.detections[0]
                    bboxC = detection.location_data.relative_bounding_box
                    ih, iw, _ = frame.shape
                    
                    x = int(bboxC.xmin * iw)
                    y = int(bboxC.ymin * ih)
                    w = int(bboxC.width * iw)
                    h = int(bboxC.height * ih)

                    # Compute padding margins
                    margin_x = int(w * 0.2)
                    margin_y = int(h * 0.2)
                    
                    x_min = max(0, x - margin_x)
                    y_min = max(0, y - margin_y)
                    x_max = min(iw, x + w + margin_x)
                    y_max = min(ih, y + h + margin_y)

                    face_crop = frame[y_min:y_max, x_min:x_max]

                    if face_crop.size > 0:
                        face_resized = cv2.resize(face_crop, img_size)
                        out_path = os.path.join(out_dir, f"img_{extracted_count:05d}.jpg")
                        cv2.imwrite(out_path, face_resized)
                        
                        extracted_count += 1
                        count_this_video += 1

            frame_idx += 1

        cap.release()

def process_all_data(cfg):
    src_data = cfg['data']['src_dir']
    out_data = cfg['data']['out_dir']
    classes = cfg['data']['classes']
    
    size_val = cfg['data'].get('img_size', 160)
    img_size = (size_val, size_val) 
    
    val_ratio = cfg['data'].get('val_ratio', 0.15)

    for cls in classes:
        if cls == "Unknown":
            continue
            
        train_videos = get_video_paths(src_data, cls, "train")
        
        if not train_videos:
            continue
        
        print(f"{cls} videos:", train_videos)
        
        # Video-level split mechanism
        if len(train_videos) > 1:
            random.shuffle(train_videos)
            n_val = max(1, round(len(train_videos) * val_ratio))
            val_videos = train_videos[:n_val]
            train_videos = train_videos[n_val:]
        else:
            val_videos = train_videos

        extract_frames(train_videos, os.path.join(out_data, "train", cls), cfg['data']['train_count'], img_size)
        extract_frames(val_videos, os.path.join(out_data, "val", cls), cfg['data']['val_count'], img_size)

        test_videos = get_video_paths(src_data, cls, "test")
        if test_videos:
            extract_frames(test_videos, os.path.join(out_data, "test", cls), cfg['data']['test_count'], img_size)
            
        print("SRC_DIR:", src_data)