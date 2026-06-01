const axios = require('axios');
const DeviceModel = require('../models/DeviceModel');

const content_map = {
  "ON": "Bật",
  "OFF": "Tắt",
  "A": "Mở cửa",
  "C": "Đóng cửa",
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

const deviceTimers = {};
const deviceIntervals = {};

exports.controlDevice = async (req, res) => {
  try {
    const { device_id, value, trigger_by, username } = req.body;
    if (!device_id || value === undefined || !trigger_by) {
      return res.status(400).json({ detail: "Thiếu thông tin điều khiển (device_id, value, trigger_by)" });
    }
    const valUpper = String(value).toUpperCase();

    if (!['Manual', 'Voice', 'Face'].includes(trigger_by)) {
      return res.status(400).json({ detail: "Trigger không hợp lệ" });
    }

    const device = await DeviceModel.getDeviceById(device_id);
    if (!device) {
      return res.status(404).json({ detail: `Không tìm thấy thiết bị '${device_id}'` });
    }

    let action_label = content_map[valUpper] || valUpper;

    // Validate value against dynamic statuses if they exist
    if (device.statuses && device.statuses.length > 0) {
      const st = device.statuses.find(s => s.value.toUpperCase() === valUpper);
      if (!st) {
        return res.status(400).json({ detail: "Giá trị điều khiển không hợp lệ cho thiết bị này" });
      }
      action_label = st.label; // Use custom label for logging
    } else {
      // Fallback for devices without dynamic statuses
      const allowedValues = ['ON', 'OFF', 'OPEN', 'CLOSE', 'RED', 'BLUE', 'GREEN', 'YELLOW'];
      if (!allowedValues.includes(valUpper)) {
        return res.status(400).json({ detail: "Giá trị không hợp lệ" });
      }
    }

    const aio_feed = device.feed_id;
    const device_name = device.name;
    const prevStatus = (device.status || 'OFF').toUpperCase();

    // Đồng bộ logic kiểm tra trạng thái Tắt với Frontend
    const isOff = (s) => ['OFF', '0', 'CLOSE', 'C', '#000000', 'BLACK'].includes(s.toUpperCase());

    let logMessage = "";
    if (isOff(prevStatus) && !isOff(valUpper)) {
      if (device_name.includes("Cửa")) {
        logMessage = `Mở ${device_name.toLowerCase()}`;
      }
      else {
        logMessage = `Bật ${device_name.toLowerCase()}`;
      }
    } else if (!isOff(prevStatus) && isOff(valUpper)) {
      if (device_name.includes("Cửa")) {
        logMessage = `Đóng ${device_name.toLowerCase()}`;
      }
      else {
        logMessage = `Tắt ${device_name.toLowerCase()}`;
      }
    } else if (!isOff(prevStatus) && !isOff(valUpper) && prevStatus !== valUpper) {
      logMessage = `Chuyển trạng thái qua ${action_label} ${device_name.toLowerCase()}`;
    } else {
      logMessage = `${action_label} ${device_name.toLowerCase()}`;
    }
    const finalLog = logMessage + " " + trigger_by_map[trigger_by];

    // send command to Adafruit
    const AIO_BASE = `https://io.adafruit.com/api/v2/${process.env.AIO_USERNAME}/feeds`;
    try {
      await axios.post(`${AIO_BASE}/${aio_feed}/data`, { value: valUpper }, {
        headers: { "X-AIO-Key": process.env.AIO_KEY, "Content-Type": "application/json" },
        timeout: 10000 // Tăng timeout lên 10 giây để tránh lỗi mạng chậm
      });
    } catch (aioe) {
      console.error(`Lỗi kết nối Adafruit IO (${aio_feed}):`, aioe.message);
      if (aioe.code === 'ECONNABORTED') {
        return res.status(504).json({ detail: "Kết nối tới Adafruit IO bị quá hạn (Timeout). Vui lòng thử lại." });
      }
      return res.status(502).json({ detail: "Lỗi kết nối Adafruit IO" });
    }

    // update status & log to database
    try {
      await DeviceModel.updateStatus(device_id, valUpper);
      await DeviceModel.logAction(req.user.user_id, device_id, finalLog);
    } catch (dbe) {
      console.warn("Lỗi lưu DB: ", dbe);
    }

    res.json({ success: true, device_id, value: finalLog });

    // --- AUTO MODE LOGIC ---
    if (deviceTimers[device_id]) {
      clearTimeout(deviceTimers[device_id]);
      delete deviceTimers[device_id];
    }
    if (deviceIntervals[device_id]) {
      clearInterval(deviceIntervals[device_id]);
      delete deviceIntervals[device_id];
    }

    try {
      const config = await DeviceModel.getConfig(device_id);
      if (config && config.auto_timeout > 0) {
        const mode = config.mode || 'none';
        const defStatus = (config.default_status || 'OFF').toUpperCase();

        if (mode === 'timer') {
          // If current state is NOT the default state, schedule revert
          if (valUpper !== defStatus) {
            deviceTimers[device_id] = setTimeout(async () => {
              try {
                // Send default status to Adafruit
                await axios.post(`${AIO_BASE}/${aio_feed}/data`, { value: defStatus }, {
                  headers: { "X-AIO-Key": process.env.AIO_KEY, "Content-Type": "application/json" }
                });
                // Update DB
                await DeviceModel.updateStatus(device_id, defStatus);
                // Sau khi hết hẹn giờ, vẫn giữ nguyên chế độ theo yêu cầu người dùng
                // await DeviceModel.updateMode(device_id, 'none');
                await DeviceModel.logAction(req.user.user_id, device_id, `Hẹn giờ: Tự động trở về trạng thái chỉ định`);
              } catch (err) {
                console.error(`Lỗi hẹn giờ thiết bị ${device_id}:`, err.message);
              }
            }, config.auto_timeout * 1000);
          }
        } else if (mode === 'auto') {
          if (!isOff(valUpper)) {
            // Lấy danh sách các trạng thái "BẬT" (loại bỏ OFF)
            let onStatuses = [];
            if (device.statuses && device.statuses.length > 0) {
              onStatuses = device.statuses.filter(s => !isOff(s.value));
            } else {
              onStatuses = [{ value: 'ON', label: 'Bật' }];
            }

            if (onStatuses.length > 0) {
              let currentIndex = onStatuses.findIndex(s => s.value.toUpperCase() === valUpper);
              if (currentIndex === -1) currentIndex = 0;

              deviceIntervals[device_id] = setInterval(async () => {
                currentIndex = (currentIndex + 1) % onStatuses.length;
                const nextStatus = onStatuses[currentIndex].value.toUpperCase();
                const nextLabel = onStatuses[currentIndex].label || nextStatus;

                try {
                  await axios.post(`${AIO_BASE}/${aio_feed}/data`, { value: nextStatus }, {
                    headers: { "X-AIO-Key": process.env.AIO_KEY, "Content-Type": "application/json" }
                  });
                  await DeviceModel.updateStatus(device_id, nextStatus);
                  // Không log khi tự động chuyển trạng thái để tránh spam theo yêu cầu người dùng
                } catch (err) {
                  console.error(`Lỗi tự động lặp thiết bị ${device_id}:`, err.message);
                }
              }, config.auto_timeout * 1000);
            }
          }
        }
      }
    } catch (cfgErr) {
      console.error("Lỗi đọc cấu hình Auto Mode: ", cfgErr.message);
    }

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
    const { device_id, name, feed_id, description, statuses } = req.body;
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
    if (statuses && Array.isArray(statuses)) {
      await DeviceModel.addDeviceStatuses(device_id, statuses);
    }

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

// --- Device Configuration & Auto Mode APIs ---

exports.getDeviceConfig = async (req, res) => {
  try {
    const { device_id } = req.query;
    if (!device_id) return res.status(400).json({ detail: 'Thiếu device_id' });
    const config = await DeviceModel.getConfig(device_id);
    const device = await DeviceModel.getDeviceById(device_id);

    if (!config) {
      return res.json({
        device_id,
        mode: 'none',
        auto_timeout: 0,
        default_status: 'OFF',
        status_default: (device && device.status_default !== null) ? device.status_default : 'ON'
      });
    }
    res.json({
      device_id,
      mode: config.mode || 'none',
      auto_timeout: config.auto_timeout,
      default_status: (config.default_status !== null) ? config.default_status : 'OFF',
      status_default: (device && device.status_default !== null) ? device.status_default : 'ON'
    });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};

exports.updateDeviceConfig = async (req, res) => {
  try {
    const { device_id, default_status, status_default, mode, auto_timeout } = req.body;
    console.log("Cập nhật cấu hình:", { device_id, default_status, status_default, mode, auto_timeout });

    if (!device_id) return res.status(400).json({ detail: 'Thiếu device_id' });

    let timeoutVal = parseInt(auto_timeout) || 0;
    if ((mode === 'timer' || mode === 'auto') && timeoutVal <= 0) {
      return res.status(400).json({ detail: 'Thời gian chờ phải lớn hơn 0 khi ở chế độ Hẹn giờ/Tự động' });
    }
    if (mode === 'none') timeoutVal = 0;

    await DeviceModel.updateConfig(device_id, default_status || 'OFF', mode || 'none', timeoutVal);

    // Luôn cập nhật status_default nếu có giá trị để đảm bảo đồng bộ
    if (status_default) {
      await DeviceModel.updateDeviceDefaultStatus(device_id, status_default);
    }

    res.json({ success: true, message: 'Cập nhật cấu hình thành công' });
  } catch (err) {
    console.error("Lỗi updateDeviceConfig:", err);
    res.status(500).json({ detail: "Lỗi Server: " + err.message });
  }
};
