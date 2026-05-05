const WarningModel = require('../models/WarningModel');
const DeviceModel = require('../models/DeviceModel');

const ALL_DEVICES = ['LED1', 'LED2'];

exports.getNotifications = async (req, res) => {
  try {
    const limit = Math.min(parseInt(req.query.limit) || 100, 500);

    const warnings = await WarningModel.getAll(limit);
    const warningItems = warnings.map(w => ({
      type: 'warning',
      content: w.content,
      label: w.sensor_name,
      created_at: w.created_at
    }));

    const controlItems = [];
    for (const device_id of ALL_DEVICES) {
      try {
        const rows = await DeviceModel.getHistory(device_id, limit);
        rows.forEach(r => controlItems.push({
          type: 'control',
          content: r.content,
          label: device_id,
          username: r.username,
          controlled_by: r.ten_nguoi_dung,
          created_at: r.created_at
        }));
      } catch (_) {}
    }

    const all = [...warningItems, ...controlItems]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limit);

    res.json({ count: all.length, data: all });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};
