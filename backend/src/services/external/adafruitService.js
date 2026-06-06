const axios = require('axios');
const mqtt = require('mqtt');
const SensorModel = require('../../models/SensorModel');

let lastValues = {};
let timerId = null;
let SENSORS = []; // Danh sách cảm biến động từ DB
let mqttClient = null;

const loadSensors = async () => {
    try {
        SENSORS = await SensorModel.getAllSensors();
        console.log('Đã load danh sách cảm biến từ DB:', SENSORS.length);
        
        // Cập nhật lại MQTT subscription nếu có cảm biến mới
        if (mqttClient && mqttClient.connected) {
            const username = process.env.AIO_USERNAME;
            SENSORS.forEach(sensor => {
                mqttClient.subscribe(`${username}/feeds/${sensor.feed_id}`);
            });
        }
    } catch (e) {
        console.error('Lỗi load danh sách cảm biến:', e.message);
    }
};

const connectMqtt = () => {
    const aioKey = process.env.AIO_KEY;
    const username = process.env.AIO_USERNAME;
    if (!aioKey || !username) return;

    mqttClient = mqtt.connect(`mqtts://${username}:${aioKey}@io.adafruit.com`, {
        port: 8883
    });

    mqttClient.on('connect', () => {
        console.log('Đã kết nối Adafruit MQTT để nhận dữ liệu Real-time');
        SENSORS.forEach(sensor => {
            mqttClient.subscribe(`${username}/feeds/${sensor.feed_id}`);
        });
    });

    mqttClient.on('message', async (topic, message) => {
        const parts = topic.split('/');
        const feed_id = parts[parts.length - 1];
        const value = message.toString();

        const sensor = SENSORS.find(s => s.feed_id === feed_id);
        if (sensor && value != null) {
            const numericVal = parseFloat(value);
            if (!isNaN(numericVal)) {
                // Nhận dữ liệu mới -> Lưu thẳng vào DB
                await SensorModel.insertData(numericVal, sensor.unit, sensor.id_sensor);
                lastValues[feed_id] = value;
            }
        }
    });

    mqttClient.on('error', (err) => {
        console.error('Lỗi kết nối Adafruit MQTT:', err.message);
    });
};

const pollAdafruit = async () => {
    const aioKey = process.env.AIO_KEY;
    const username = process.env.AIO_USERNAME;
    if (!aioKey || !username) return;

    const AIO_BASE = `https://io.adafruit.com/api/v2/${username}/feeds`;

    for (const sensor of SENSORS) {
        const { feed_id, id_sensor, unit } = sensor;
        try {
            const resp = await axios.get(`${AIO_BASE}/${feed_id}/data/last`, {
                headers: { "X-AIO-Key": aioKey },
                timeout: 5000
            });
            const value = resp.data.value;

            // Luôn lưu dữ liệu vào DB mỗi lần poll định kỳ thành công
            if (value != null) {
                const numericVal = parseFloat(value);
                if (!isNaN(numericVal)) {
                    await SensorModel.insertData(numericVal, unit, id_sensor);
                    lastValues[feed_id] = value;
                }
            }
        } catch (e) {
            // console.warn(`Lỗi poll feed ${feed_id}:`, e.message);
        }
    }
};

exports.startPolling = async () => {
    const interval = parseInt(process.env.POLL_INTERVAL) || 180000;
    await loadSensors();
    
    // Kết nối MQTT để lấy dữ liệu realtime
    connectMqtt();

    // Chạy lần đầu sau 2s
    setTimeout(() => { pollAdafruit(); }, 2000);
    
    // Sau đó chạy định kỳ mỗi 3 phút làm fallback
    timerId = setInterval(pollAdafruit, interval);
    console.log(`Đã kích hoạt MQTT Realtime và Polling ngầm mỗi ${interval}ms`);
};

exports.stopPolling = () => {
    if (timerId) clearInterval(timerId);
    if (mqttClient) mqttClient.end();
};

exports.reloadThresholds = loadSensors;

exports.sendDataToFeed = async (feed_id, value) => {
    const aioKey = process.env.AIO_KEY;
    const username = process.env.AIO_USERNAME;
    if (!aioKey || !username) {
        throw new Error("Thiếu cấu hình Adafruit API Key hoặc Username");
    }

    const AIO_BASE = `https://io.adafruit.com/api/v2/${username}/feeds`;
    
    return await axios.post(`${AIO_BASE}/${feed_id}/data`, { value }, {
        headers: { "X-AIO-Key": aioKey, "Content-Type": "application/json" },
        timeout: 10000 // Timeout 10s cho thao tác điều khiển
    });
};
