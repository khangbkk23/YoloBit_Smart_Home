-- Tạo database
DROP DATABASE IF EXISTS yolohome2;
CREATE DATABASE yolohome2 CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
use yolohome2;

-- Đảm bảo session hiện tại dùng utf8mb4
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;


-- 1. Tạo bảng Feed (Bảng cha/gốc cho thiết bị và đối tượng)
CREATE TABLE Feed (
    id_feed VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tạo bảng Feed_Value lưu các dữ liệu từ Adafruit gửi lên
CREATE TABLE Feed_Value (
    ID VARCHAR(255) PRIMARY KEY,
    ID_Feed VARCHAR(255) NOT NULL,
    value VARCHAR(255) NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (ID_Feed) REFERENCES Feed(id_feed) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 2. Tạo bảng Người dùng
CREATE TABLE User (
    id_user INT AUTO_INCREMENT PRIMARY KEY,
    fullname VARCHAR(255) NOT NULL,
    username VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(50)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. Tạo bảng Thiết bị
CREATE TABLE Device (
    id_device VARCHAR(255) PRIMARY KEY,
    Name VARCHAR(255) NOT NULL,
    description TEXT,
    status VARCHAR(50),
    feed_id VARCHAR(255) UNIQUE, -- 1-1 với Feed
    FOREIGN KEY (feed_id) REFERENCES Feed(id_feed) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Tạo bảng Trạng thái thiết bị (Thực thể con của Device)
CREATE TABLE Device_Status (
    id_status INT AUTO_INCREMENT PRIMARY KEY,
    device_id VARCHAR(255) NOT NULL,
    status_value VARCHAR(50) NOT NULL, -- Giá trị thực tế điều khiển (ví dụ: red, black, 0, 30, OPEN, CLOSE)
    status_label VARCHAR(100),         -- Tên hiển thị UI (ví dụ: Đỏ, Đen (Tắt), Low, High, Mở, Đóng)
    FOREIGN KEY (device_id) REFERENCES Device(id_device) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Tạo bảng Đối tượng quan trắc
CREATE TABLE Object_observe (
    id_object_observe VARCHAR(255) PRIMARY KEY,
    name VARCHAR(255) NOT NULL,
    description TEXT,
    upper_limit FLOAT,
    lower_limit FLOAT,
    unit VARCHAR(50),
    feed_id VARCHAR(255) UNIQUE, -- 1-1 với Feed
    FOREIGN KEY (feed_id) REFERENCES Feed(id_feed) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. Tạo bảng Dữ liệu quan trắc (Lưu trữ log từ sensor)
CREATE TABLE Object_data (
    id_object_data INT AUTO_INCREMENT PRIMARY KEY,
    value FLOAT,
    unit VARCHAR(50),
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    object_id VARCHAR(255),
    FOREIGN KEY (object_id) REFERENCES Object_observe(id_object_observe) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 7. Tạo bảng Cảnh báo
CREATE TABLE Warning (
    id_warning INT AUTO_INCREMENT PRIMARY KEY,
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    object_id VARCHAR(255),
    FOREIGN KEY (object_id) REFERENCES Object_observe(id_object_observe) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

--- CÁC BẢNG TRUNG GIAN (CHO QUAN HỆ N-N) ---

-- 8. Bảng Điều khiển (Người dùng -> Thiết bị)
CREATE TABLE Control (
    user_id INT,
    device_id VARCHAR(255),
    content TEXT,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, device_id, created_at),
    FOREIGN KEY (user_id) REFERENCES User(id_user),
    FOREIGN KEY (device_id) REFERENCES Device(id_device)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 9. Bảng Quan sát (Người dùng -> Đối tượng)
CREATE TABLE Object_observe_log (
    user_id INT,
    object_id VARCHAR(255),
    PRIMARY KEY (user_id, object_id),
    FOREIGN KEY (user_id) REFERENCES User(id_user),
    FOREIGN KEY (object_id) REFERENCES Object_observe(id_object_observe)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 10. Bảng Nhận cảnh báo (Người dùng -> Cảnh báo)
CREATE TABLE Warning_log (
    user_id INT,
    warning_id INT,
    PRIMARY KEY (user_id, warning_id),
    FOREIGN KEY (user_id) REFERENCES User(id_user),
    FOREIGN KEY (warning_id) REFERENCES Warning(id_warning)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

