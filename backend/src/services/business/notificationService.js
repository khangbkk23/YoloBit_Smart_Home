const WarningModel = require('../../models/WarningModel');
const DeviceModel = require('../../models/DeviceModel');

// Get log from Sensor and Device History
class NotificationService {
  // Get notifications from Sensor and Device History
  async getNotifications(limitValue) {
    const limit = Math.min(parseInt(limitValue) || 100, 500);

    const warnings = await WarningModel.getAll(limit);
    const warningItems = warnings.map(w => ({
      type: 'warning',
      content: w.content,
      label: w.sensor_name,
      created_at: w.created_at
    }));

    const controlRows = await DeviceModel.getAllHistory(limit);
    const controlItems = controlRows.map(r => ({
      type: 'control',
      content: r.content,
      label: r.device_id,
      username: r.username,
      controlled_by: r.fullname,
      created_at: r.created_at
    }));

    const all = [...warningItems, ...controlItems]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limit);

    return { count: all.length, data: all };
  }
}

module.exports = new NotificationService();
