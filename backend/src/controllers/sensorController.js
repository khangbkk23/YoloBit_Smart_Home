const SensorModel = require('../models/SensorModel');
const DeviceModel = require('../models/DeviceModel');
const { reloadThresholds } = require('../services/adafruitService');

// Lấy realtime data từ database
exports.getRealTime = async (req, res) => {
  try {
    const results = {};

    // Get all object observes (sensors) from DB
    const sensorList = await SensorModel.getAllSensors();
    for (const s of sensorList) {
      const history = await SensorModel.getHistory(s.id_object_observe, 1);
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
    const limit = parseInt(req.query.limit) || 50;
    const doi_tuong_id = req.query.doi_tuong_id;
    if (!doi_tuong_id) return res.status(400).json({ detail: "Thiếu doi_tuong_id" });
    if (limit < 1 || limit > 1000) return res.status(400).json({ detail: "Limit phải từ 1 đến 1000" });

    const rows = await SensorModel.getHistory(doi_tuong_id, limit);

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

    const data = rows.map(r => ({
      id: r.ID,
      value: r.value,
      don_vi: r.unit,
      created_at: r.updated_at
    }));

    res.json({
      doi_tuong_id: doi_tuong_id,
      ten_doi_tuong: rows.length > 0 ? rows[0].ten_doi_tuong : null,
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
    const { doi_tuong_id } = req.query;
    if (!doi_tuong_id) return res.status(400).json({ detail: 'Thiếu doi_tuong_id' });
    const thr = await SensorModel.getThresholds(doi_tuong_id);
    res.json({ doi_tuong_id, ...thr });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
};

exports.updateThreshold = async (req, res) => {
  try {
    const { doi_tuong_id, upper, lower } = req.body;
    if (!doi_tuong_id) return res.status(400).json({ detail: 'Thiếu doi_tuong_id' });
    if (upper == null || lower == null) return res.status(400).json({ detail: 'Thiếu upper hoặc lower' });
    if (parseFloat(lower) >= parseFloat(upper)) return res.status(400).json({ detail: 'Ngưỡng thấp phải nhỏ hơn ngưỡng cao' });

    await SensorModel.updateThresholds(doi_tuong_id, parseFloat(upper), parseFloat(lower));
    await reloadThresholds();
    res.json({ success: true, doi_tuong_id, upper: parseFloat(upper), lower: parseFloat(lower) });
  } catch (e) {
    res.status(500).json({ detail: e.message });
  }
};
