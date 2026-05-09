const SensorModel = require('../models/SensorModel');
const DeviceModel = require('../models/DeviceModel');
const { reloadThresholds } = require('../services/adafruitService');

// Lấy realtime data từ database
exports.getRealTime = async (req, res) => {
  try {
    const results = {};

    const sensorList = await SensorModel.getAllSensors();
    for (const s of sensorList) {
      const history = await SensorModel.getHistory(s.id_sensor, 1);
      results[s.feed_id] = history.length > 0 ? history[0].value : "0";
    }

    // Get all device statuses
    const devices = await DeviceModel.getAllDevices();
    devices.forEach(device => {
      results[device.feed_id] = device.status || "OFF";
    });

    res.json(results);
  } catch (e) {
    res.status(500).json({ detail: "Lỗi đọc dữ liệu database", error: e.message });
  }
};

exports.getHistory = async (req, res) => {
  try {
    const num = parseInt((req.query.limit))
    let limit = 50;
    if (num <= 1000) limit = num;
    const sensor_id = req.query.sensor_id;
    if (!sensor_id) return res.status(400).json({ detail: "Thiếu đối tượng quan trắc cần theo dõi trong param" });

    const rows = await SensorModel.getHistory(sensor_id, limit);

    let stats = null;
    if (rows.length > 0) {
      const values = rows.map(r => parseFloat(r.value)).filter(v => !isNaN(v));
      if (values.length > 0) {
        stats = {
          min: Math.min(...values),
          max: Math.max(...values),
          avg: +(values.reduce((a, b) => a + b, 0) / values.length).toFixed(2)
        };
      }
    }
    console.log(rows)

    const data = rows.map(r => ({
      id: r.ID,
      value: r.value,
      don_vi: r.unit,
      created_at: r.updated_at
    }));

    res.json({
      sensor_id: sensor_id,
      sensor_name: rows.length > 0 ? rows[0].sensor_name : null,
      count: data.length,
      stats,
      data
    });

  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
};

exports.getThreshold = async (req, res) => {
  try {
    const { sensor_id } = req.query;
    if (!sensor_id) return res.status(400).json({ detail: 'Thiếu sensor_id' });
    const thr = await SensorModel.getThresholds(sensor_id);
    res.json({ sensor_id, ...thr });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
};

exports.updateThreshold = async (req, res) => {
  try {
    const { sensor_id, upper, lower } = req.body;
    if (!sensor_id) return res.status(400).json({ detail: 'Thiếu sensor_id' });
    if (upper == null || lower == null) return res.status(400).json({ detail: 'Thiếu upper hoặc lower' });
    if (parseFloat(lower) >= parseFloat(upper)) return res.status(400).json({ detail: 'Ngưỡng thấp phải nhỏ hơn ngưỡng cao' });

    await SensorModel.updateThresholds(sensor_id, parseFloat(upper), parseFloat(lower));
    await reloadThresholds();
    res.json({ success: true, sensor_id, upper: parseFloat(upper), lower: parseFloat(lower) });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
};
