import serial.tools.list_ports
import time
import sys
from Adafruit_IO import MQTTClient

# ================== CONFIG ==================
AIO_USERNAME = "hoangtranktmt0611"
AIO_KEY = "aio_YWWK02eL2gHKPF1MErK4NF87jfok"

# Feeds
FEED_LED = "bbc-led"
FEED_TEMP = "bbc-temp"
FEED_HUMI = "bbc-humi"
FEED_LUX = "bbc-lux"
FEED_STATUS = "bbc-status"   # dùng để điều khiển

# ================== MQTT ==================
def connected(client):
    print("✅ Ket noi thanh cong...")
    client.subscribe(FEED_LED)
    client.subscribe(FEED_STATUS)

def subscribe(client , userdata , mid , granted_qos):
    print("✅ Subscribe thanh cong...")

def disconnected(client):
    print("❌ Ngat ket noi...")
    sys.exit(1)

def message(client , feed_id , payload):
    print("📩 Nhan tu Adafruit:", feed_id, payload)

    if isMicrobitConnected:
        # gửi lệnh xuống YoLoBit
        cmd = payload.strip() + "\n"
        ser.write(cmd.encode())

# ================== SERIAL ==================
def getPort():
    ports = serial.tools.list_ports.comports()
    for port in ports:
        if "USB Serial Device" in str(port):
            return str(port).split(" ")[0]
    return None

# ================== CONNECT SERIAL ==================
ser = None
isMicrobitConnected = False

portName = getPort()
if portName:
    print("🔌 Ket noi Serial:", portName)
    ser = serial.Serial(port=portName, baudrate=115200)
    isMicrobitConnected = True
else:
    print("❌ Khong tim thay YoLoBit")

# ================== MQTT INIT ==================
client = MQTTClient(AIO_USERNAME , AIO_KEY)
client.on_connect = connected
client.on_disconnect = disconnected
client.on_message = message
client.on_subscribe = subscribe

client.connect()
client.loop_background()

# ================== PROCESS DATA ==================
def processData(data):
    # format: !1:TEMP:30#
    data = data.replace("!", "").replace("#", "")
    parts = data.split(":")

    print("📥 UART:", parts)

    try:
        if parts[1] == "TEMP":
            client.publish(FEED_TEMP, parts[2])

        elif parts[1] == "HUMI":
            client.publish(FEED_HUMI, parts[2])

        elif parts[1] == "LUX":
            client.publish(FEED_LUX, parts[2])

    except Exception as e:
        print("⚠️ Loi parse:", e)

# ================== READ SERIAL ==================
buffer = ""

def readSerial():
    global buffer

    if ser.in_waiting > 0:
        buffer += ser.read(ser.in_waiting).decode()

        while "!" in buffer and "#" in buffer:
            start = buffer.find("!")
            end = buffer.find("#")

            packet = buffer[start:end+1]
            processData(packet)

            buffer = buffer[end+1:]

# ================== MAIN LOOP ==================
while True:
    if isMicrobitConnected:
        readSerial()

    time.sleep(1)