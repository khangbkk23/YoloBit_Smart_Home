const deviceService = require('../services/business/deviceService');

// Standard: Request -> Validate -> Service -> Response
// Điều khiển thiết bị
// Req: body { device_id, value, trigger_by, username }
// Res: { success, device_id, value }
exports.controlDevice = async (req, res) => {
  try {
    const { device_id, value, trigger_by, username } = req.body;
    if (!device_id || value === undefined || !trigger_by) {
      return res.status(400).json({ detail: "Thiếu thông tin điều khiển (device_id, value, trigger_by)" });
    }

    if (!['Manual', 'Voice', 'Face'].includes(trigger_by)) {
      return res.status(400).json({ detail: "Trigger không hợp lệ" });
    }

    const result = await deviceService.processControl(device_id, value, trigger_by, req.user.user_id);
    res.json(result);
  } catch (err) {
    const statusCode = err.statusCode || 500;
    res.status(statusCode).json({ detail: err.message || "Lỗi hệ thống" });
  }
};

// Lấy trạng thái thiết bị
// Req: query { device_id }
// Res: { device_id, status }
exports.getStatus = async (req, res) => {
  try {
    const result = await deviceService.getStatus(req.query.device_id);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message });
  }
};

// Lấy lịch sử điều khiển
// Req: query { thiet_bi_id, limit }
// Res: { thiet_bi_id, count, data }
exports.getHistory = async (req, res) => {
  try {
    const result = await deviceService.getHistory(req.query.thiet_bi_id, req.query.limit);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message });
  }
};

// Lấy danh sách toàn bộ thiết bị
// Req: None
// Res: { devices }
exports.getDevices = async (req, res) => {
  try {
    const result = await deviceService.getDevices();
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message });
  }
};

// Thêm thiết bị / linh kiện mới - cái này phát triển sau
// Req: body { device_id, name, feed_id, description, statuses }
// Res: { success, message }
exports.addComponent = async (req, res) => {
  try {
    const result = await deviceService.addComponent(req.body);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message });
  }
};

// Lấy cấu hình hiện tại của thiết bị
// Req: query { device_id }
// Res: { device_id, mode, auto_timeout, default_status, status_default }
exports.getDeviceConfig = async (req, res) => {
  try {
    const result = await deviceService.getDeviceConfig(req.query.device_id);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message });
  }
};

// Cập nhật cấu hình mới của thiết bị
// Req: body { device_id, default_status, status_default, mode, auto_timeout }
// Res: { success, message }
exports.updateDeviceConfig = async (req, res) => {
  try {
    const result = await deviceService.updateDeviceConfig(req.body);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message });
  }
};
