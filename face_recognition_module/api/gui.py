import os
import sys
import math
import numpy as np
import torch
import onnxruntime as ort
import gradio as gr
from torchvision import transforms
from facenet_pytorch import MTCNN
import glob
import cv2

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from conf.config import load_config

cfg = load_config("conf/config.yaml")
CLASSES = cfg['data']['classes']
IMG_SIZE = cfg['data']['img_size']
SAVE_DIR = cfg['model']['save_dir']
CONFIDENCE_THRESHOLD = 0.6
SMOOTH_ALPHA = 0.7

target_arch = "facenet" if "facenet" in cfg['model']['architectures'] else cfg['model']['architectures'][0]
ONNX_MODEL_PATH = os.path.join(SAVE_DIR, f"{target_arch}.onnx")

if not os.path.exists(ONNX_MODEL_PATH):
    print(f"Error: Model not found at {ONNX_MODEL_PATH}")
    sys.exit(1)

DEVICE = 'cuda' if torch.cuda.is_available() else 'cpu'
PROVIDERS = ['CUDAExecutionProvider', 'CPUExecutionProvider'] if torch.cuda.is_available() else ['CPUExecutionProvider']

session = ort.InferenceSession(ONNX_MODEL_PATH, providers=PROVIDERS)
input_name = session.get_inputs()[0].name
mtcnn = MTCNN(keep_all=True, device=DEVICE, min_face_size=60, thresholds=[0.6, 0.7, 0.7])

def softmax(x):
    e_x = np.exp(x - np.max(x))
    return e_x / e_x.sum(axis=1, keepdims=True)

def preprocess_crop(face_crop):
    img = cv2.resize(face_crop, (IMG_SIZE, IMG_SIZE))
    img = img.astype(np.float32) / 255.0
    
    mean = np.array([0.485, 0.456, 0.406], dtype=np.float32)
    std = np.array([0.229, 0.224, 0.225], dtype=np.float32)
    img = (img - mean) / std

    img = np.transpose(img, (2, 0, 1))
    return np.expand_dims(img, axis=0)

def get_center(box):
    return ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)

def match_face_id(new_box, prev_dict, threshold=50):
    c_new = get_center(new_box)
    best_match = None
    min_dist = threshold
    
    for face_id, data in prev_dict.items():
        prev_box = data['box']
        c_prev = get_center(prev_box)
        dist = math.hypot(c_new[0] - c_prev[0], c_new[1] - c_prev[1])
        if dist < min_dist:
            min_dist = dist
            best_match = face_id
            
    return best_match

prev_probs_dict = {}

def predict_and_draw(image):
    global prev_probs_dict

    if image is None:
        return None

    MAX_SIZE = 480
    h, w = image.shape[:2]
    scale = MAX_SIZE / max(w, h)
    if scale < 1:
        new_w, new_h = int(w * scale), int(h * scale)
        image = cv2.resize(image, (new_w, new_h))
    
    h, w = image.shape[:2]

    boxes, _ = mtcnn.detect(image)

    if boxes is None or len(boxes) == 0:
        cv2.putText(image, "No face detected", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (255, 80, 80), 2)
        prev_probs_dict.clear()
        return image

    new_prev_probs_dict = {}

    for box in boxes:
        x1, y1, x2, y2 = [int(b) for b in box]
        box_w = x2 - x1
        box_h = y2 - y1

        pad_x = int(box_w * 0.15)
        pad_y = int(box_h * 0.15)
        
        x1p = max(0, x1 - pad_x)
        y1p = max(0, y1 - pad_y)
        x2p = min(w, x2 + pad_x)
        y2p = min(h, y2 + pad_y)

        if x2p <= x1p or y2p <= y1p:
            continue

        face_crop = image[y1p:y2p, x1p:x2p]
        input_data = preprocess_crop(face_crop)

        outputs = session.run(None, {input_name: input_data})
        probs = softmax(outputs[0])[0]

        matched_id = match_face_id((x1, y1, x2, y2), prev_probs_dict)
        
        if matched_id:
            smooth_probs = (SMOOTH_ALPHA * prev_probs_dict[matched_id]['probs'] + (1 - SMOOTH_ALPHA) * probs)
            face_id = matched_id
        else:
            smooth_probs = probs
            face_id = f"face_{np.random.randint(100000)}"

        new_prev_probs_dict[face_id] = {'box': (x1, y1, x2, y2), 'probs': smooth_probs}

        pred_idx = int(np.argmax(smooth_probs))
        confidence = float(smooth_probs[pred_idx])

        if pred_idx >= len(CLASSES) or confidence < CONFIDENCE_THRESHOLD:
            pred_class = "Unknown"
            color = (255, 80, 80)
        else:
            pred_class = CLASSES[pred_idx]
            color = (0, 120, 255)

        cv2.rectangle(image, (x1, y1), (x2, y2), color, 2)
        
        label_text = f"{pred_class} {confidence*100:.0f}%"
        (text_w, text_h), _ = cv2.getTextSize(label_text, cv2.FONT_HERSHEY_SIMPLEX, 0.6, 2)
        cv2.rectangle(image, (x1, max(0, y1 - text_h - 10)), (x1 + text_w, y1), color, -1)
        cv2.putText(image, label_text, (x1, max(0, y1 - 5)), cv2.FONT_HERSHEY_SIMPLEX, 0.6, (255, 255, 255), 2)
        
    prev_probs_dict = new_prev_probs_dict
    return image

# UI
with gr.Blocks(title="Smart Home Face Recognition", theme=gr.themes.Soft()) as demo:
    gr.Markdown("# 🏠 Smart Home Face Recognition System")
    gr.Markdown(
        f"Model: **{target_arch.upper()}** | Threshold: **{CONFIDENCE_THRESHOLD*100:.0f}%**\n\n"
        "🔵 Known | 🔴 Unknown"
    )

    with gr.Tabs():
        with gr.TabItem("🎥 Live Webcam"):
            with gr.Row():
                with gr.Column():
                    webcam_input = gr.Image(
                        label="Webcam Feed",
                        sources=["webcam"],
                        type="numpy",
                        streaming=True
                    )
                with gr.Column():
                    live_image_out = gr.Image(label="Kết quả nhận diện")

            webcam_input.stream(
                fn=predict_and_draw,
                inputs=webcam_input,
                outputs=live_image_out,
                stream_every=0.1
            )

        with gr.TabItem("📁 Image Uploading"):
            with gr.Row():
                with gr.Column():
                    upload_input = gr.Image(label="Upload Image", sources=["upload"], type="numpy")
                    submit_btn = gr.Button("🔍 Phân tích ảnh", variant="primary")
                with gr.Column():
                    upload_image_out = gr.Image(label="Kết quả nhận diện")

            submit_btn.click(
                fn=predict_and_draw,
                inputs=upload_input,
                outputs=upload_image_out
            )

            test_path = os.path.join(cfg['data']['out_dir'], "test")
            if os.path.exists(test_path):
                example_list = glob.glob(os.path.join(test_path, "*", "*.jpg"))[:5]
                if example_list:
                    gr.Examples(examples=example_list, inputs=upload_input)

if __name__ == "__main__":
    demo.launch(server_name="0.0.0.0", server_port=7860, share=True)