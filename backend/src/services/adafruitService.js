const axios = require('axios');
const SensorModel = require('../models/SensorModel');
const WarningModel = require('../models/WarningModel');

const SENSOR_FEED_MAP = {
    "bbc-temp": ["TE1", "°C"],
    "bbc-humi": ["HU1", "%"]
};

const WARNING_COOLDOWN = 5 * 60 * 1000; // 5 phút
const lastWarningTime = {};
let lastValues = {};
let timerId = null;
let THRESHOLDS = {};

const loadThresholds = async () => {
    for (const [, [doi_tuong_id]] of Object.entries(SENSOR_FEED_MAP)) {
        try {
            THRESHOLDS[doi_tuong_id] = await SensorModel.getThresholds(doi_tuong_id);
        } catch (e) {
            console.warn(`Không load được ngưỡng cho ${doi_tuong_id}:`, e.message);
        }
    }
    console.log('Đã load ngưỡng cảnh báo từ DB:', JSON.stringify(THRESHOLDS));
};

const pollAdafruit = async () => {
    const aioKey = process.env.AIO_KEY;
    if (!aioKey) return;
    const AIO_BASE = `https://io.adafruit.com/api/v2/${process.env.AIO_USERNAME}/feeds`;
    for (const [feed, [doi_tuong_id, don_vi]] of Object.entries(SENSOR_FEED_MAP)) {
        try {
            const resp = await axios.get(`${AIO_BASE}/${feed}/data/last`, {
                headers: { "X-AIO-Key": aioKey },
                timeout: 5000
            });
            const value = resp.data.value;

            if (value && value !== lastValues[feed]) {
                const numericVal = parseFloat(value);
                if (!isNaN(numericVal)) {
                    await SensorModel.insertData(numericVal, don_vi, doi_tuong_id);
                    lastValues[feed] = value;

                    // Kiểm tra ngưỡng và tạo cảnh báo nếu cần
                    const thr = THRESHOLDS[doi_tuong_id];
                    if (thr) {
                        const now = Date.now();
                        const lastWarn = lastWarningTime[doi_tuong_id] || 0;
                        let msg = null;
                        if (numericVal > thr.upper)
                            msg = `Cảnh báo: ${thr.name} vượt ngưỡng cao (${numericVal}${don_vi} > ${thr.upper}${don_vi})`;
                        else if (numericVal < thr.lower)
                            msg = `Cảnh báo: ${thr.name} xuống dưới ngưỡng thấp (${numericVal}${don_vi} < ${thr.lower}${don_vi})`;

                        if (msg && now - lastWarn > WARNING_COOLDOWN) {
                            await WarningModel.insert(msg, doi_tuong_id);
                            lastWarningTime[doi_tuong_id] = now;
                        }
                    }
                }
            }
        } catch (e) {
            // Bỏ qua lỗi từng feed
        }
    }
};

exports.startPolling = async () => {
    const interval = parseInt(process.env.POLL_INTERVAL) || 30000;
    await loadThresholds();
    setTimeout(() => { pollAdafruit(); }, 2000);
    timerId = setInterval(pollAdafruit, interval);
    console.log(`Bắt đầu lấy dữ liệu Adafruit ngầm mỗi ${interval}ms`);
};

exports.stopPolling = () => {
    if (timerId) clearInterval(timerId);
};

exports.reloadThresholds = loadThresholds;
