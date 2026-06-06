const sensorService = require('../services/business/sensorService');

// Lấy dữ liệu Realtime cho tất cả các cảm biến và thiết bị
// Req: None
// Res: { [feed_id]: value }
exports.getRealTime = async (req, res) => {
  try {
    const results = await sensorService.getRealTime();
    res.json(results);
  } catch (e) {
    res.status(e.statusCode || 500).json({ detail: "Lỗi đọc dữ liệu database", error: e.message });
  }
};

// Lấy lịch sử dữ liệu cảm biến
// Req: query { sensor_id, limit }
// Res: { sensor_id, sensor_name, count, stats, data }
exports.getHistory = async (req, res) => {
  try {
    const result = await sensorService.getHistory(req.query.sensor_id, req.query.limit);
    res.json(result);
  } catch (e) {
    res.status(e.statusCode || 500).json({ detail: e.message });
  }
};

// Lấy ngưỡng cảnh báo của cảm biến
// Req: query { sensor_id }
// Res: { sensor_id, upper, lower }
exports.getThreshold = async (req, res) => {
  try {
    const result = await sensorService.getThreshold(req.query.sensor_id);
    res.json(result);
  } catch (e) {
    res.status(e.statusCode || 500).json({ detail: e.message });
  }
};

// Cập nhật ngưỡng cảnh báo của cảm biến
// Req: body { sensor_id, upper, lower }
// Res: { success, sensor_id, upper, lower }
exports.updateThreshold = async (req, res) => {
  try {
    const { sensor_id, upper, lower } = req.body;
    const result = await sensorService.updateThreshold(sensor_id, upper, lower);
    res.json(result);
  } catch (e) {
    res.status(e.statusCode || 500).json({ detail: e.message });
  }
};
