use yolohome;

-- Test query
SELECT 
    u.fullname AS 'Người dùng',
    dt.name AS 'Đối tượng theo dõi',
    dl.value AS 'Giá trị',
    dl.unit AS 'Đơn vị'
FROM User u
JOIN Object_observe_log qs ON u.id_user = qs.user_id
JOIN Object_observe dt ON qs.object_id = dt.id_object_observe
LEFT JOIN Object_data dl ON dt.id_object_observe = dl.object_id;

-- Test trigger
INSERT INTO Object_data (value, unit, object_id)
VALUES (40.5, '°C', 'TE1'); -- 40.5 > 35