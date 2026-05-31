use yolohome2;

-- Xóa dữ liệu cũ (nếu có) để tránh lỗi duplicate
DELETE FROM Device_Status WHERE device_id IN ('LED1', 'FAN1', 'DOOR1');

-- Thêm trạng thái cho Đèn (LED1)
INSERT INTO Device_Status (device_id, status_value, status_label) VALUES 
('LED1', '#FF0000', 'Đỏ'),
('LED1', '#0000FF', 'Xanh dương'),
('LED1', '#00FF00', 'Xanh lá'),
('LED1', '#FFFF00', 'Vàng'),
('LED1', '#000000', 'Đen (Tắt)');

-- Thêm trạng thái cho Quạt (FAN1)
INSERT INTO Device_Status (device_id, status_value, status_label) VALUES 
('FAN1', '0', 'Tắt'),
('FAN1', '30', 'Low'),
('FAN1', '60', 'Normal'),
('FAN1', '100', 'High');

-- Thêm trạng thái cho Cửa (DOOR1)
INSERT INTO Device_Status (device_id, status_value, status_label) VALUES 
('DOOR1', 'A', 'Mở cửa'),
('DOOR1', 'C', 'Đóng cửa');
