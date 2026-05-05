use yolohome;
-- 1. Thêm dữ liệu vào Feed (Luồng dữ liệu)
INSERT INTO Feed (id_feed, name) VALUES 
('BBC_TE1', 'Nhiệt độ phòng khách'), 
('BBC_HU1', 'Độ ẩm phòng khách'), 
('BBC_TE2', 'Nhiệt độ phòng ngủ'),
('BBC_HU2', 'Độ ẩm phòng ngủ'),
('BBC_LI1', 'Cường độ ánh sáng phòng khách'),
('BBC_LI2', 'Cường độ ánh sáng phòng ngủ'),
('BBC_LED1', 'Đèn LED phòng khách'),
('BBC_LED2', 'Đèn LED phòng ngủ');

-- 1.1. Thêm dữ liệu vào Feed_Value (Dữ liệu giả lập từ Adafruit)
INSERT INTO Feed_Value (ID, ID_Feed, value, created_at) VALUES 
('FV001', 'BBC_TE1', '25.5', NOW()),
('FV002', 'BBC_HU1', '20.0', NOW()),
('FV003', 'BBC_LED1', 'ON', NOW());


-- 2. Thêm Người dùng (Mật khẩu nên được hash, ở đây mình để tạm text)
INSERT INTO User (fullname, username, password, role) VALUES 
('Nguyễn Văn Admin', 'admin', 'admin_123', 'admin'),
('Trần Thị User', 'user01', 'user_123', 'user');

-- 3. Thêm Thiết bị (Liên kết với Feed số 3 - Máy bơm)
INSERT INTO Device (id_device, Name, description, status, feed_id) VALUES 
('LED1', 'Đèn LED phòng khách', 'Tự động bật khi trời tối', 'Off', 'BBC_LED1'),
('LED2', 'Đèn LED phòng ngủ', 'Tự động bật khi trời tối', 'Off', 'BBC_LED2');

-- 4. Thêm Đối tượng quan trắc (Liên kết với Feed 1 và 2)
INSERT INTO Object_observe (id_object_observe, name, description, upper_limit, lower_limit, feed_id) VALUES 
('HU1', 'Độ ẩm phòng khách', 'Đo độ ẩm không khí phòng khách', 80.0, 30.0, 'BBC_HU1'),
('TE1', 'Nhiệt độ phòng khách', 'Đo nhiệt độ không khí phòng khách', 35.0, 15.0, 'BBC_TE1'),
('HU2', 'Độ ẩm phòng ngủ', 'Đo độ ẩm không khí phòng ngủ', 80.0, 30.0, 'BBC_HU2'),
('TE2', 'Nhiệt độ phòng ngủ', 'Đo nhiệt độ không khí phòng ngủ', 35.0, 15.0, 'BBC_TE2'),
('LI1', 'Cường độ ánh sáng phòng khách', 'Đo cường độ ánh sáng phòng khách', 80.0, 30.0, 'BBC_LI1'),
('LI2', 'Cường độ ánh sáng phòng ngủ', 'Đo cường độ ánh sáng phòng ngủ', 80.0, 30.0, 'BBC_LI2');

-- 5. Giả lập Dữ liệu quan trắc gửi về
INSERT INTO Object_data (value, unit, object_id) VALUES 
(25.5, '%', 'HU1'), -- Độ ẩm đang thấp (dưới ngưỡng 30)
(32.0, '°C', 'TE1');

-- 6. Tạo một Cảnh báo (Do độ ẩm thấp)
INSERT INTO Warning (content, object_id) VALUES 
('Cảnh báo: Độ ẩm xuống quá thấp!', 'HU1');

-- 7. Thiết lập quan hệ N-N (Phân quyền quan sát và nhận tin)
INSERT INTO Object_observe_log (user_id, object_id) VALUES (1, 'HU1'), (1, 'TE1');
INSERT INTO Object_observe_log (user_id, object_id) VALUES (2, 'HU1');

-- Gửi thông báo cho Admin
INSERT INTO Warning_log (user_id, warning_id) VALUES (1, 1);

-- Lưu vết Admin điều khiển máy bơm
INSERT INTO Control (user_id, device_id, content) VALUES 
(1, 'LED1', 'Bật máy bơm thủ công');