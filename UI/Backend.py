from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from dotenv import load_dotenv
import sqlite3
import bcrypt
import jwt
import datetime
import requests
import os
from functools import wraps
from Adafruit_IO import MQTTClient
import threading

load_dotenv()

app = Flask(__name__, static_folder=".")
CORS(app)
mqtt_client = None
mqtt_ready = False
# ── Config ─────────────────────────────────────────────────────────────────────
SECRET_KEY   = "yolohome-secret-change-in-production"
AIO_USERNAME = "hoangtranktmt0611"
AIO_KEY      = "aio_YWWK02eL2gHKPF1MErK4NF87jfok" # os.getenv("AIO_KEY", "")   # đọc từ file .env
AIO_BASE     = f"https://io.adafruit.com/api/v2/{AIO_USERNAME}/feeds"
DB_PATH      = "yolohome.db"
# ── Realtime sensor state ─────────────────────────────────────
sensor_data = {
    "temperature": None,
    "humidity": None,
    "led": None
}
# ── MQTT CALLBACK ─────────────────────────────────────────────
def mqtt_connected(client):
    print("✅ MQTT connected")
    client.subscribe("bbc-temp")
    client.subscribe("bbc-humi")
    client.subscribe("bbc-led")
    client.subscribe("bbc-status")

def mqtt_message(client, feed_id, payload):
    print(f"[MQTT] {feed_id} = {payload}")
    try:
        value = float(payload)
    except:
        value = payload
    if feed_id == "bbc-temp":
        sensor_data["temperature"] = payload
    elif feed_id == "bbc-humi":
        sensor_data["humidity"] = payload
    elif feed_id == "bbc-led":
        sensor_data["led"] = payload

def mqtt_disconnected(client):
    print("❌ MQTT disconnected, retrying...")
    while True:
        try:
            client.connect()
            return
        except:
            import time
            time.sleep(5)

def start_mqtt():
    global mqtt_client, mqtt_ready
    mqtt_client = MQTTClient(AIO_USERNAME, AIO_KEY)
    mqtt_client.on_connect = mqtt_connected
    mqtt_client.on_message = mqtt_message
    mqtt_client.on_disconnect = mqtt_disconnected

    mqtt_client.connect()
    mqtt_ready = True
    mqtt_client.loop_blocking()

# ── Database ───────────────────────────────────────────────────────────────────
def init_db():
    conn = sqlite3.connect(DB_PATH)
    conn.execute("""
        CREATE TABLE IF NOT EXISTS users (
            id            INTEGER PRIMARY KEY AUTOINCREMENT,
            username      TEXT UNIQUE NOT NULL,
            password_hash TEXT NOT NULL,
            created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
    """)
    conn.commit()
    conn.close()

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

# ── Auth middleware ────────────────────────────────────────────────────────────
def require_auth(f):
    @wraps(f)
    def decorated(*args, **kwargs):
        auth = request.headers.get("Authorization", "")
        if not auth.startswith("Bearer "):
            return jsonify({"error": "Chưa đăng nhập"}), 401
        try:
            payload = jwt.decode(auth[7:], SECRET_KEY, algorithms=["HS256"])
        except jwt.ExpiredSignatureError:
            return jsonify({"error": "Phiên đăng nhập đã hết hạn"}), 401
        except jwt.InvalidTokenError:
            return jsonify({"error": "Token không hợp lệ"}), 401
        request.user = payload
        return f(*args, **kwargs)
    return decorated

# ── Serve frontend ─────────────────────────────────────────────────────────────
@app.route("/")
def index():
    return send_from_directory(".", "index.html")

# ── Đăng ký ───────────────────────────────────────────────────────────────────
@app.route("/api/register", methods=["POST"])
def register():
    data     = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")

    if not username or not password:
        return jsonify({"error": "Vui lòng nhập đầy đủ thông tin"}), 400
    if len(username) < 3:
        return jsonify({"error": "Tên đăng nhập phải có ít nhất 3 ký tự"}), 400
    if len(password) < 6:
        return jsonify({"error": "Mật khẩu phải có ít nhất 6 ký tự"}), 400

    pw_hash = bcrypt.hashpw(password.encode(), bcrypt.gensalt()).decode()
    try:
        conn = get_db()
        conn.execute("INSERT INTO users (username, password_hash) VALUES (?, ?)",
                     (username, pw_hash))
        conn.commit()
        conn.close()
        return jsonify({"message": "Đăng ký thành công"}), 201
    except sqlite3.IntegrityError:
        return jsonify({"error": "Tên đăng nhập đã tồn tại"}), 409

# ── Đăng nhập ─────────────────────────────────────────────────────────────────
@app.route("/api/login", methods=["POST"])
def login():
    data     = request.get_json() or {}
    username = data.get("username", "").strip()
    password = data.get("password", "")

    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE username = ?", (username,)).fetchone()
    conn.close()

    if not user or not bcrypt.checkpw(password.encode(), user["password_hash"].encode()):
        return jsonify({"error": "Sai tên đăng nhập hoặc mật khẩu"}), 401

    token = jwt.encode({
        "user_id":  user["id"],
        "username": user["username"],
        "exp":      datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(hours=24)
    }, SECRET_KEY, algorithm="HS256")

    return jsonify({"token": token, "username": user["username"]})

# ── Đăng xuất ─────────────────────────────────────────────────────────────────
@app.route("/api/logout", methods=["POST"])
def logout():
    # JWT stateless — client xóa token là đủ
    return jsonify({"message": "Đã đăng xuất"})

# ── Đọc sensor (yêu cầu đăng nhập) ───────────────────────────────────────────
@app.route("/api/sensor", methods=["GET"])
# @require_auth
def get_sensor():
    return jsonify({
        "bbc-temp": sensor_data["temperature"],
        "bbc-humi": sensor_data["humidity"],
        # "bbc-lux": sensor_data["lux"],
        "bbc-led": sensor_data["led"]
    })
# ── Điều khiển LED (yêu cầu đăng nhập) ───────────────────────────────────────
@app.route("/api/led", methods=["POST"])
@require_auth
def control_led():
    global mqtt_client, mqtt_ready

    if not mqtt_ready or mqtt_client is None:
        return jsonify({"error": "MQTT chưa sẵn sàng"}), 503

    data = request.get_json() or {}
    value = data.get("value", "").upper()

    if value not in ("ON", "OFF"):
        return jsonify({"error": "Giá trị phải là ON hoặc OFF"}), 400

    try:
        mqtt_client.publish("bbc-led", value)
        return jsonify({"success": True, "value": value})
    except Exception as e:
        print("MQTT ERROR:", e)
        return jsonify({"error": "MQTT lỗi"}), 500

# ── Entry point ────────────────────────────────────────────────────────────────
if __name__ == "__main__":
    init_db()

    mqtt_thread = threading.Thread(target=start_mqtt)
    mqtt_thread.daemon = True
    mqtt_thread.start()

    print("YoloHome backend chạy tại http://localhost:5000")
    app.run(debug=True, port=5000)