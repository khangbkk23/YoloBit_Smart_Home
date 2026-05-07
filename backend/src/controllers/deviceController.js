const axios = require('axios');
const DeviceModel = require('../models/DeviceModel');

const content_map = {
  "ON": "Bật",
  "OFF": "Tắt",
  "OPEN": "Mở cửa",
  "CLOSE": "Đóng cửa",
  "RED": "Đổi màu Đỏ",
  "BLUE": "Đổi màu Xanh dương",
  "GREEN": "Đổi màu Xanh lá",
  "YELLOW": "Đổi màu Vàng"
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

    const allowedValues = ['ON', 'OFF', 'OPEN', 'CLOSE', 'RED', 'BLUE', 'GREEN', 'YELLOW'];
    if (!allowedValues.includes(valUpper)) {
      return res.status(400).json({ detail: "Giá trị không hợp lệ" });
    }

    if (!['Manual', 'Voice', 'Face'].includes(trigger_by)) {
      return res.status(400).json({ detail: "Trigger không hợp lệ" });
    }

    const device = await DeviceModel.getDeviceById(device_id);
    if (!device) {
      return res.status(404).json({ detail: `Không tìm thấy thiết bị '${device_id}'` });
    }

    const aio_feed = device.feed_id;

    // send command to Adafruit
    const AIO_BASE = `https://io.adafruit.com/api/v2/${process.env.AIO_USERNAME}/feeds`;
    try {
      await axios.post(`${AIO_BASE}/${aio_feed}/data`, { value: valUpper }, {
        headers: { "X-AIO-Key": process.env.AIO_KEY, "Content-Type": "application/json" },
        timeout: 5000
      });
    } catch (aioe) {
      console.warn("Lỗi kết nối Adafruit IO: ", aioe.message);
      // For development, we might just continue or return error. Let's return error.
      return res.status(502).json({ detail: "Lỗi kết nối Adafruit IO" });
    }

    // update status & log to database
    try {
      await DeviceModel.updateStatus(device_id, valUpper);
      await DeviceModel.logAction(req.user.user_id, device_id, (content_map[valUpper] || valUpper) + " " + trigger_by_map[trigger_by]);
    } catch (dbe) {
      console.warn("Lỗi lưu DB: ", dbe);
    }

    res.json({ success: true, device_id, value: (content_map[valUpper] || valUpper) + " " + trigger_by_map[trigger_by] });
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

exports.getDevices = async (req, res) => {
  try {
    const devices = await DeviceModel.getAllDevices();
    res.json({ devices });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

exports.addComponent = async (req, res) => {
  try {
    const { device_id, name, feed_id, description } = req.body;
    if (!device_id || !name || !feed_id) {
      return res.status(400).json({ detail: "Vui lòng cung cấp đủ device_id, name, feed_id" });
    }

    // Verify feed on adafruit
    const AIO_BASE = `https://io.adafruit.com/api/v2/${process.env.AIO_USERNAME}/feeds`;
    try {
      await axios.get(`${AIO_BASE}/${feed_id}`, {
        headers: { "X-AIO-Key": process.env.AIO_KEY }
      });
    } catch (aioe) {
      return res.status(404).json({ detail: `Feed-key '${feed_id}' không tồn tại trên Adafruit IO` });
    }

    await DeviceModel.addDevice(device_id, name, feed_id, description);

    // Gửi lệnh OFF mặc định lên Adafruit IO khi thêm mới
    try {
      await axios.post(`${AIO_BASE}/${feed_id}/data`, { value: 'OFF' }, {
        headers: { "X-AIO-Key": process.env.AIO_KEY, "Content-Type": "application/json" }
      });
    } catch (e) {
      console.warn("Lỗi gửi OFF lên Adafruit IO khi thêm thiết bị:", e.message);
    }

    res.json({ success: true, message: "Thêm linh kiện thành công!" });
  } catch (err) {
    if (err.code === 'ER_DUP_ENTRY') {
      return res.status(400).json({ detail: "ID thiết bị hoặc Feed-key đã tồn tại trong hệ thống." });
    }
    res.status(500).json({ detail: err.message });
  }
};
