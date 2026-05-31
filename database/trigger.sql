USE yolohome2;

-- Đảm bảo session hiện tại dùng utf8mb4
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

DELIMITER $$

-- =====================================================================
-- TRIGGER 1: BEFORE INSERT on Sensor_data
-- Mục đích: Kiểm tra unit không được để trống trước khi ghi vào DB
-- =====================================================================
DROP TRIGGER IF EXISTS before_insert_sensor_data$$

CREATE TRIGGER before_insert_sensor_data
BEFORE INSERT ON Sensor_data
FOR EACH ROW
BEGIN
    IF NEW.unit IS NULL OR TRIM(NEW.unit) = '' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Lỗi: Đơn vị (unit) không được để trống khi ghi dữ liệu cảm biến.';
    END IF;
END$$

-- =====================================================================
-- TRIGGER 2: AFTER INSERT on Sensor_data
-- Mục đích: Tự động tạo cảnh báo (Warning) chống spam khi giá trị vượt ngưỡng
-- =====================================================================
DROP TRIGGER IF EXISTS after_insert_sensor_data_warning$$

CREATE TRIGGER after_insert_sensor_data_warning
AFTER INSERT ON Sensor_data
FOR EACH ROW
BEGIN
    DECLARE v_nguong_tren   FLOAT;
    DECLARE v_nguong_duoi   FLOAT;
    DECLARE v_ten_cam_bien  VARCHAR(255);
    
    -- Biến tạm để lưu nội dung cảnh báo/thông báo
    DECLARE v_new_warning   VARCHAR(255);
    DECLARE v_last_warning  VARCHAR(255);
    DECLARE v_is_normal     BOOLEAN DEFAULT FALSE;

    -- Lấy ngưỡng và tên đối tượng từ bảng Sensor thay vì Object_observe
    SELECT upper_limit, lower_limit, name
    INTO   v_nguong_tren, v_nguong_duoi, v_ten_cam_bien
    FROM   Sensor
    WHERE  id_sensor = NEW.sensor_id;

    -- Lấy ra nội dung log MỚI NHẤT của cảm biến này từ bảng Warning
    SELECT content INTO v_last_warning
    FROM Warning
    WHERE sensor_id = NEW.sensor_id
    ORDER BY id_warning DESC 
    LIMIT 1;

    -- 1. Kiểm tra vượt ngưỡng trên
    IF v_nguong_tren IS NOT NULL AND NEW.value > v_nguong_tren THEN
        SET v_new_warning = CONCAT(
            'CẢNH BÁO CAO: ', v_ten_cam_bien,
            ' đang ở mức ', NEW.value, ' ', NEW.unit,
            ' — vượt ngưỡng trên (', v_nguong_tren, ' ', NEW.unit, ')'
        );
        
    -- 2. Kiểm tra xuống dưới ngưỡng dưới
    ELSEIF v_nguong_duoi IS NOT NULL AND NEW.value < v_nguong_duoi THEN
        SET v_new_warning = CONCAT(
            'CẢNH BÁO THẤP: ', v_ten_cam_bien,
            ' đang ở mức ', NEW.value, ' ', NEW.unit,
            ' — xuống dưới ngưỡng (', v_nguong_duoi, ' ', NEW.unit, ')'
        );
        
    -- 3. Trường hợp dữ liệu bình thường (nằm trong khoảng an toàn)
    ELSE
        SET v_is_normal = TRUE;
        SET v_new_warning = CONCAT(
            'THÔNG BÁO: ', v_ten_cam_bien, 
            ' đã trở lại mức bình thường (', NEW.value, ' ', NEW.unit, ')'
        );
    END IF;

    -- XỬ LÝ GHI LOG VÀO BẢNG WARNING (Đã áp dụng logic chống spam)
    IF v_is_normal = FALSE THEN
        -- Trường hợp có CẢNH BÁO (Cao/Thấp): 
        
        IF NEW.value > v_nguong_tren THEN
            -- Đang ở trạng thái CAO: Chỉ ghi log nếu log cuối cùng KHÔNG bắt đầu bằng 'CẢNH BÁO CAO'
            IF v_last_warning IS NULL OR v_last_warning NOT LIKE 'CẢNH BÁO CAO%' THEN
                INSERT INTO Warning (content, sensor_id)
                VALUES (v_new_warning, NEW.sensor_id);
            END IF;
            
        ELSEIF NEW.value < v_nguong_duoi THEN
            -- Đang ở trạng thái THẤP: Chỉ ghi log nếu log cuối cùng KHÔNG bắt đầu bằng 'CẢNH BÁO THẤP'
            IF v_last_warning IS NULL OR v_last_warning NOT LIKE 'CẢNH BÁO THẤP%' THEN
                INSERT INTO Warning (content, sensor_id)
                VALUES (v_new_warning, NEW.sensor_id);
            END IF;
        END IF;
        
    ELSE
        -- Trường hợp BÌNH THƯỜNG:
        -- Chỉ ghi log "trở lại bình thường" nếu trạng thái ngay trước đó LÀ MỘT CẢNH BÁO (Cao hoặc Thấp).
        IF v_last_warning IS NOT NULL AND v_last_warning LIKE 'CẢNH BÁO%' THEN
            INSERT INTO Warning (content, sensor_id)
            VALUES (v_new_warning, NEW.sensor_id);
        END IF;
    END IF;
    
END$$

DELIMITER ;