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

    const controlRows = await DeviceModel.getAllHistory(limit);
    const controlItems = controlRows.map(r => ({
      type: 'control',
      content: r.content,
      label: r.device_id,
      username: r.username,
      controlled_by: r.ten_nguoi_dung,
      created_at: r.created_at
    }));

    const all = [...warningItems, ...controlItems]
      .sort((a, b) => new Date(b.created_at) - new Date(a.created_at))
      .slice(0, limit);

    res.json({ count: all.length, data: all });
  } catch (err) {
    res.status(500).json({ detail: err.message });
  }
};
