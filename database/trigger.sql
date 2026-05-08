use yolohome2;
SET NAMES utf8mb4;
SET CHARACTER SET utf8mb4;

DELIMITER $$

-- TRIGGER 1: BEFORE INSERT on Object_data
-- Mục đích: Kiểm tra unit không được để trống trước khi ghi vào DB
CREATE TRIGGER before_insert_du_lieu
BEFORE INSERT ON Object_data
FOR EACH ROW
BEGIN
    IF NEW.unit IS NULL OR TRIM(NEW.unit) = '' THEN
        SIGNAL SQLSTATE '45000'
        SET MESSAGE_TEXT = 'Lỗi: Đơn vị (unit) không được để trống khi ghi dữ liệu quan trắc.';
    END IF;
END$$


DROP TRIGGER IF EXISTS after_insert_du_lieu_canh_bao;

DELIMITER $$

CREATE TRIGGER after_insert_du_lieu_canh_bao
AFTER INSERT ON Object_data
FOR EACH ROW
BEGIN
    DECLARE v_nguong_tren   FLOAT;
    DECLARE v_nguong_duoi   FLOAT;
    DECLARE v_ten_doi_tuong VARCHAR(255);
    
    -- Biến tạm để lưu nội dung cảnh báo/thông báo
    DECLARE v_new_warning   VARCHAR(255);
    DECLARE v_last_warning  VARCHAR(255);
    DECLARE v_is_normal     BOOLEAN DEFAULT FALSE;

    -- Lấy ngưỡng và tên đối tượng từ bảng Object_observe
    SELECT upper_limit, lower_limit, name
    INTO   v_nguong_tren, v_nguong_duoi, v_ten_doi_tuong
    FROM   Object_observe
    WHERE  id_object_observe = NEW.object_id;

    -- DỜI BƯỚC NÀY LÊN TRÊN:
    -- Lấy ra nội dung log MỚI NHẤT của thiết bị này từ bảng Warning
    -- để làm cơ sở so sánh trạng thái trước khi quyết định ghi log mới
    SELECT content INTO v_last_warning
    FROM Warning
    WHERE object_id = NEW.object_id
    ORDER BY id_warning DESC 
    LIMIT 1;

    -- 1. Kiểm tra vượt ngưỡng trên
    IF v_nguong_tren IS NOT NULL AND NEW.value > v_nguong_tren THEN
        SET v_new_warning = CONCAT(
            'CẢNH BÁO CAO: ', v_ten_doi_tuong,
            ' đang ở mức ', NEW.value, ' ', NEW.unit,
            ' — vượt ngưỡng trên (', v_nguong_tren, ' ', NEW.unit, ')'
        );
        
    -- 2. Kiểm tra xuống dưới ngưỡng dưới
    ELSEIF v_nguong_duoi IS NOT NULL AND NEW.value < v_nguong_duoi THEN
        SET v_new_warning = CONCAT(
            'CẢNH BÁO THẤP: ', v_ten_doi_tuong,
            ' đang ở mức ', NEW.value, ' ', NEW.unit,
            ' — xuống dưới ngưỡng (', v_nguong_duoi, ' ', NEW.unit, ')'
        );
        
    -- 3. Trường hợp dữ liệu bình thường (nằm trong khoảng an toàn)
    ELSE
        SET v_is_normal = TRUE;
        SET v_new_warning = CONCAT(
            'THÔNG BÁO: ', v_ten_doi_tuong, 
            ' đã trở lại mức bình thường (', NEW.value, ' ', NEW.unit, ')'
        );
    END IF;

    -- XỬ LÝ GHI LOG VÀO BẢNG WARNING
    IF v_is_normal = FALSE THEN
        -- Trường hợp có CẢNH BÁO (Cao/Thấp): 
        -- Chỉ ghi nếu chưa có log nào, hoặc chuỗi cảnh báo mới khác chuỗi cảnh báo cũ (tránh spam)
        IF v_last_warning IS NULL OR v_last_warning != v_new_warning THEN
            INSERT INTO Warning (content, object_id)
            VALUES (v_new_warning, NEW.object_id);
        END IF;
        
    ELSE
        -- Trường hợp BÌNH THƯỜNG:
        -- Chỉ ghi log "trở lại bình thường" nếu trạng thái ngay trước đó LÀ MỘT CẢNH BÁO.
        -- Bằng cách check xem log cũ có bắt đầu bằng chữ 'CẢNH BÁO' hay không.
        IF v_last_warning IS NOT NULL AND v_last_warning LIKE 'CẢNH BÁO%' THEN
            INSERT INTO Warning (content, object_id)
            VALUES (v_new_warning, NEW.object_id);
        END IF;
    END IF;
    
END$$

DELIMITER ;

-- TRIGGER 3: AFTER INSERT on Feed_Value
CREATE TRIGGER after_feed_value_insert
AFTER INSERT ON Feed_Value
FOR EACH ROW
BEGIN
    DECLARE v_doi_tuong_id VARCHAR(255);
    DECLARE v_don_vi VARCHAR(50);
    DECLARE v_float_value FLOAT;

    -- Kiểm tra xem ID_Feed có thuộc về Object_observe (Cảm biến) nào không
    SELECT id_object_observe INTO v_doi_tuong_id
    FROM Object_observe
    WHERE feed_id = NEW.ID_Feed
    LIMIT 1;

    -- Nếu là dữ liệu quan trắc thì lưu log
    IF v_doi_tuong_id IS NOT NULL THEN
        -- Ép kiểu giá trị thành số thực
        SET v_float_value = CAST(NEW.value AS FLOAT);

        -- Lấy unit từ bản ghi quan trắc gần đây nhất của đối tượng này
        SELECT unit INTO v_don_vi 
        FROM Object_data 
        WHERE object_id = v_doi_tuong_id 
        ORDER BY updated_at DESC 
        LIMIT 1;

        -- [PHẦN SỬA LỖI] Nếu không tìm thấy unit cũ, gán giá trị mặc định để không bị Trigger 1 chặn
        IF v_don_vi IS NULL OR TRIM(v_don_vi) = '' THEN
            SET v_don_vi = 'N/A'; -- Bạn có thể đổi 'N/A' thành đơn vị mặc định tùy ý
        END IF;

        -- Insert thẳng vào log dữ liệu quan trắc
        INSERT INTO Object_data (value, unit, object_id, updated_at)
        VALUES (v_float_value, v_don_vi, v_doi_tuong_id, NEW.created_at);
    END IF;
END $$