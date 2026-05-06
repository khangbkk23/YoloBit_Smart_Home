const axios = require('axios');
const DeviceModel = require('../models/DeviceModel');

const DEVICE_FEED_MAP = {
  "LED1": "bbc-led1",
  "LED2": "bbc-led2",
  "LED3": "bbc-led3"
};

const content_map = {
  "ON": "Bật đèn",
  "OFF": "Tắt đèn",
  "OPEN": "Mở cửa",
  "CLOSE": "Đóng cửa",
}

const trigger_by_map = {
  "Manual": "thủ công",
  "Voice": "bằng giọng nói",
  "Face": "bằng khuôn mặt"
}

exports.controlLed = async (req, res) => {
  try {
    const { device_id, value, trigger_by } = req.body;
    const valUpper = value.toUpperCase();
    if (!['ON', 'OFF', 'OPEN', 'CLOSE'].includes(valUpper)) {
      return res.status(400).json({ detail: "Giá trị không hợp lệ" });
    }

    if (!['Manual', 'Voice', 'Face'].includes(trigger_by)) {
      return res.status(400).json({ detail: "Trigger không hợp lệ" });
    }

    const aio_feed = DEVICE_FEED_MAP[device_id];
    if (!aio_feed) {
      return res.status(404).json({ detail: `Không tìm thấy thiết bị '${device_id}'` });
    }

    // send command to Adafruit
    const AIO_BASE = `https://io.adafruit.com/api/v2/${process.env.AIO_USERNAME}/feeds`;
    try {
      await axios.post(`${AIO_BASE}/${aio_feed}/data`, { value: valUpper }, {
        headers: { "X-AIO-Key": process.env.AIO_KEY, "Content-Type": "application/json" },
        timeout: 5000
      });
    } catch (aioe) {
      return res.status(502).json({ detail: "Lỗi kết nối Adafruit IO" });
    }

    // update status & log to database
    try {
      await DeviceModel.updateStatus(device_id, valUpper);
      await DeviceModel.logAction(req.user.user_id, device_id, content_map[valUpper] + " " + trigger_by_map[trigger_by]);
    } catch (dbe) {
      console.warn("Lỗi lưu DB: ", dbe);
    }

    res.json({ success: true, device_id, value: content_map[valUpper] + " " + trigger_by_map[trigger_by] });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

exports.getStatus = async (req, res) => {
  try {
    const { device_id } = req.query;
    if (!device_id) return res.status(400).json({ detail: 'Thiếu device_id' });
    const status = await DeviceModel.getStatus(device_id);
    res.json({ device_id, status: status || 'OFF' });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

exports.getHistory = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 50;
    const device_id = req.query.thiet_bi_id || 'LED1';
    if (limit < 1 || limit > 1000) return res.status(400).json({ detail: "limit phải từ 1 đến 1000" });

    const rows = await DeviceModel.getHistory(device_id, limit);
    const data = rows.map(r => ({
      value: r.content,
      controlled_by: r.ten_nguoi_dung,
      username: r.username,
      created_at: r.created_at
    }));

    res.json({ thiet_bi_id: device_id, count: data.length, data });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};
