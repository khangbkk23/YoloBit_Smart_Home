import os
import sys
import numpy as np
import onnxruntime as ort
import gradio as gr
from PIL import Image, ImageDraw, ImageFont
from torchvision import transforms
from facenet_pytorch import MTCNN
import glob

sys.path.append(os.path.abspath(os.path.join(os.path.dirname(__file__), '..')))
from conf.config import load_config

cfg = load_config("conf/config.yaml")
CLASSES = cfg['data']['classes']
IMG_SIZE = cfg['data']['img_size']
SAVE_DIR = cfg['model']['save_dir']
CONFIDENCE_THRESHOLD = 0.7
SMOOTH_ALPHA = 0.7

target_arch = "facenet" if "facenet" in cfg['model']['architectures'] else cfg['model']['architectures'][0]
ONNX_MODEL_PATH = os.path.join(SAVE_DIR, f"{target_arch}.onnx")

if not os.path.exists(ONNX_MODEL_PATH):
    print(f"Error: Model not found at {ONNX_MODEL_PATH}")
    sys.exit(1)

session = ort.InferenceSession(ONNX_MODEL_PATH, providers=['CPUExecutionProvider'])
input_name = session.get_inputs()[0].name

mtcnn = MTCNN(keep_all=True, device='cpu', min_face_size=40)

data_transforms = transforms.Compose([
    transforms.Resize((IMG_SIZE, IMG_SIZE)),
    transforms.ToTensor(),
    transforms.Normalize(mean=[0.485, 0.456, 0.406],
                         std=[0.229, 0.224, 0.225])
])

def entropy(probs):
    return -np.sum(probs * np.log(probs + 1e-9))

def margin(probs):
    sorted_probs = np.sort(probs)[::-1]
    return sorted_probs[0] - sorted_probs[1]
def softmax(x):
    e_x = np.exp(x - np.max(x))
    return e_x / e_x.sum(axis=1, keepdims=True)

def preprocess_crop(face_crop):
    img = face_crop.convert('RGB')
    tensor = data_transforms(img).unsqueeze(0)
    return tensor.numpy().astype(np.float32)

prev_probs_dict = {}

def predict_and_draw(image):
    global prev_probs_dict

    if image is None:
        return None

    if isinstance(image, np.ndarray):
        image = Image.fromarray(image)

    image = image.convert('RGB')

    MAX_SIZE = 720
    w, h = image.size
    scale = MAX_SIZE / max(w, h)
    if scale < 1:
        image = image.resize((int(w * scale), int(h * scale)))

    draw = ImageDraw.Draw(image)

    boxes, _ = mtcnn.detect(image)

    if boxes is None or len(boxes) == 0:
        draw.text((10, 10), "No face detected", fill=(255, 80, 80))
        prev_probs_dict.clear()
        return image

    new_prev_probs_dict = {}

    for box in boxes:
        x1, y1, x2, y2 = [int(b) for b in box]

        # padding
        pad = 10
        x1p = max(0, x1 - pad)
        y1p = max(0, y1 - pad)
        x2p = min(image.width, x2 + pad)
        y2p = min(image.height, y2 + pad)

        face_crop = image.crop((x1p, y1p, x2p, y2p))
        input_data = preprocess_crop(face_crop)

        outputs = session.run(None, {input_name: input_data})
        probs = softmax(outputs[0])[0]

        face_id = f"{x1}_{y1}_{x2}_{y2}"

        if face_id in prev_probs_dict:
            smooth_probs = (
                SMOOTH_ALPHA * prev_probs_dict[face_id]
                + (1 - SMOOTH_ALPHA) * probs
            )
        else:
            smooth_probs = probs

        new_prev_probs_dict[face_id] = smooth_probs

        pred_idx = int(np.argmax(smooth_probs))
        confidence = float(smooth_probs[pred_idx])

        ent = entropy(smooth_probs)
        mar = margin(smooth_probs)

        if (
            pred_idx >= len(CLASSES)
            or confidence < CONFIDENCE_THRESHOLD
            or ent > 0.9
            or mar < 0.25
        ):
            pred_class = "Unknown"
            color = (255, 80, 80)
        else:
            pred_class = CLASSES[pred_idx]
            color = (0, 120, 255)

        box_h = y2 - y1
        font_size = max(12, int(box_h * 0.1))

        try:
            font = ImageFont.truetype(
                "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
                font_size
            )
        except:
            font = ImageFont.load_default()

        draw.rectangle([x1, y1, x2, y2], outline=color, width=3)

        label_text = f"{pred_class}\n{confidence*100:.1f}%"

        text_bbox = draw.multiline_textbbox((0, 0), label_text, font=font)
        text_w = text_bbox[2] - text_bbox[0]
        text_h = text_bbox[3] - text_bbox[1]

        padding = int(font_size * 0.4)
        label_y = y2 + 6

        draw.rectangle(
            [x1, label_y, x1 + text_w + padding*2, label_y + text_h + padding*2],
            fill=color
        )

        draw.multiline_text(
            (x1 + padding, label_y + padding),
            label_text,
            fill="white",
            font=font,
            align="left"
        )
    prev_probs_dict = new_prev_probs_dict

    return image

#UI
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
                        type="pil",
                        streaming=True
                    )
                with gr.Column():
                    live_image_out = gr.Image(label="Kết quả nhận diện")

            webcam_input.stream(
                fn=predict_and_draw,
                inputs=webcam_input,
                outputs=live_image_out,
                stream_every=0.3
            )

        with gr.TabItem("📁 Tải ảnh lên"):
            with gr.Row():
                with gr.Column():
                    upload_input = gr.Image(label="Upload Image", sources=["upload"], type="pil")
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