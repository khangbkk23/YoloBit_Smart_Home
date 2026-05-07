const axios = require('axios');
const SensorModel = require('../models/SensorModel');

let lastValues = {};
let timerId = null;
let SENSORS = []; // Danh sách cảm biến động từ DB

const loadSensors = async () => {
    try {
        SENSORS = await SensorModel.getAllSensors();
        console.log('Đã load danh sách cảm biến từ DB:', SENSORS.length);
    } catch (e) {
        console.error('Lỗi load danh sách cảm biến:', e.message);
    }
};

const pollAdafruit = async () => {
    const aioKey = process.env.AIO_KEY;
    const username = process.env.AIO_USERNAME;
    if (!aioKey || !username) return;

    const AIO_BASE = `https://io.adafruit.com/api/v2/${username}/feeds`;

    for (const sensor of SENSORS) {
        const { feed_id, id_object_observe, unit, upper_limit, lower_limit, name } = sensor;
        try {
            const resp = await axios.get(`${AIO_BASE}/${feed_id}/data/last`, {
                headers: { "X-AIO-Key": aioKey },
                timeout: 5000
            });
            const value = resp.data.value;

            // Luôn lưu dữ liệu vào DB mỗi lần poll thành công (kể cả giá trị không đổi)
            if (value != null) {
                const numericVal = parseFloat(value);
                if (!isNaN(numericVal)) {
                    // Lưu vào DB
                    await SensorModel.insertData(numericVal, unit, id_object_observe);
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
    // Chạy lần đầu sau 2s
    setTimeout(() => { pollAdafruit(); }, 2000);
    // Sau đó chạy định kỳ
    timerId = setInterval(pollAdafruit, interval);
    console.log(`Bắt đầu lấy dữ liệu Adafruit ngầm mỗi ${interval}ms`);
};

exports.stopPolling = () => {
    if (timerId) clearInterval(timerId);
};

exports.reloadThresholds = loadSensors;
