from flask import Flask, request, jsonify
import base64
import numpy as np
import cv2

from api.publisher import publish

app = Flask(__name__)

def preprocess_image(base64_str):
    img_data = base64.b64decode(base64_str)
    np_arr = np.frombuffer(img_data, np.uint8)
    img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    return img

@app.route("/predict", methods=["POST"])
def predict_api():
    data = request.json
    img = preprocess_image(data["image"])

    # TODO: detect + crop + predict
    label = predict(img)

    publish(label)

    return jsonify({"label": label})

if __name__ == "__main__":
    app.run(host="0.0.0.0", port=5000)