use yolohome2;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;
-- 1. Thêm dữ liệu vào Feed (Luồng dữ liệu)
INSERT INTO Feed (id_feed, name) VALUES 
('bbc-temp', 'Nhiệt độ'), 
('bbc-humi', 'Độ ẩm'), 
('bbc-light', 'Ánh sáng'),
('bbc-led1', 'Đèn NEO'),
('bbc-fan', 'Quạt mini'),
('bbc-status', 'Cửa thông minh');

-- 1.1. Thêm dữ liệu vào Feed_Value (Dữ liệu giả lập từ Adafruit)
INSERT INTO Feed_Value (ID, ID_Feed, value, created_at) VALUES 
('FV001', 'bbc-temp', '25.5', NOW()),
('FV002', 'bbc-humi', '60.0', NOW()),
('FV003', 'bbc-led1', 'OFF', NOW());


-- 2. Thêm Người dùng
INSERT INTO User (fullname, username, password, role) VALUES 
('Nguyễn Văn Admin', 'admin', 'admin_123', 'admin'),
('Trần Thị User', 'user01', 'user_123', 'user');

-- 3. Thêm Thiết bị
INSERT INTO Device (id_device, Name, description, status, feed_id) VALUES 
('LED1', 'Đèn NEO', 'Đèn LED nhiều màu', 'OFF', 'bbc-led1'),
('FAN1', 'Quạt mini', 'Quạt làm mát', 'OFF', 'bbc-fan'),
('DOOR1', 'Cửa thông minh', 'Cửa mở bằng khuôn mặt', 'CLOSE', 'bbc-status');

-- 4. Thêm Đối tượng quan trắc
INSERT INTO Object_observe (id_object_observe, name, description, upper_limit, lower_limit, unit, feed_id) VALUES 
('TEMP', 'Nhiệt độ', 'Đo nhiệt độ không khí', 35.0, 15.0, '°C', 'bbc-temp'),
('HUMI', 'Độ ẩm', 'Đo độ ẩm không khí', 80.0, 30.0, '%', 'bbc-humi'),
('LIGHT', 'Ánh sáng', 'Đo cường độ ánh sáng', 80.0, 10.0, 'lux', 'bbc-light');

-- 5. Giả lập Dữ liệu quan trắc gửi về
INSERT INTO Object_data (value, unit, object_id) VALUES 
(60.0, '%', 'HUMI'),
(26.0, '°C', 'TEMP'),
(40.0, 'lux', 'LIGHT');

-- 6. Tạo một Cảnh báo
INSERT INTO Warning (content, object_id) VALUES 
('Cảnh báo: Độ ẩm xuống thấp!', 'HUMI');

-- 7. Thiết lập quan hệ N-N (Phân quyền quan sát và nhận tin)
INSERT INTO Object_observe_log (user_id, object_id) VALUES (1, 'HUMI'), (1, 'TEMP'), (1, 'LIGHT');
INSERT INTO Object_observe_log (user_id, object_id) VALUES (2, 'TEMP');

-- Gửi thông báo cho Admin
INSERT INTO Warning_log (user_id, warning_id) VALUES (1, 1);

-- Lưu vết Admin điều khiển đèn
INSERT INTO Control (user_id, device_id, content) VALUES 
(1, 'LED1', 'Bật đèn thủ công');