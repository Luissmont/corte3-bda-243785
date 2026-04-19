CREATE OR REPLACE VIEW v_mascotas_vacunacion_pendiente AS
SELECT 
    m.id AS mascota_id,
    m.nombre AS nombre_mascota,
    d.nombre AS nombre_dueno,
    iv.id AS vacuna_id,
    iv.nombre AS nombre_vacuna
FROM mascotas m
CROSS JOIN inventario_vacunas iv
INNER JOIN duenos d ON m.dueno_id = d.id
LEFT JOIN vacunas_aplicadas va 
    ON m.id = va.mascota_id AND iv.id = va.vacuna_id
WHERE va.id IS NULL;