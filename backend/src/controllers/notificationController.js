const notificationService = require('../services/business/notificationService');

// Lấy danh sách thông báo và lịch sử điều khiển
// Req: query { limit }
// Res: { count, data }
exports.getNotifications = async (req, res) => {
  try {
    const result = await notificationService.getNotifications(req.query.limit);
    res.json(result);
  } catch (err) {
    const status = err.statusCode || 500;
    res.status(status).json({ detail: err.message || "Lỗi hệ thống" });
  }
};
