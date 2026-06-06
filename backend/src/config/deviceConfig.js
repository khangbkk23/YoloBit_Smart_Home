const content_map = {
  "ON": "Bật",
  "OFF": "Tắt",
  "A": "Mở cửa",
  "C": "Đóng cửa",
  "RED": "Đổi màu Đỏ",
  "BLUE": "Đổi màu Xanh dương",
  "GREEN": "Đổi màu Xanh lá",
  "YELLOW": "Đổi màu Vàng"
};

const trigger_by_map = {
  "Manual": "thủ công",
  "Voice": "bằng giọng nói",
  "Face": "bằng khuôn mặt"
};

const isOffValue = (value) => {
  return ['OFF', '0', 'CLOSE', 'C', '#000000', 'BLACK'].includes(String(value).toUpperCase());
};

const allowedValues = ['ON', 'OFF', 'OPEN', 'CLOSE', 'RED', 'BLUE', 'GREEN', 'YELLOW'];

module.exports = {
  content_map,
  trigger_by_map,
  isOffValue,
  allowedValues
};
