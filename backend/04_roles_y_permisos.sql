DROP ROLE IF EXISTS admin_clinica;
DROP ROLE IF EXISTS recepcion_clinica;
DROP ROLE IF EXISTS veterinario_clinica;

CREATE ROLE admin_clinica NOLOGIN;
CREATE ROLE recepcion_clinica NOLOGIN;
CREATE ROLE veterinario_clinica NOLOGIN;

GRANT USAGE ON SCHEMA public TO admin_clinica, recepcion_clinica, veterinario_clinica;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO admin_clinica;
GRANT ALL PRIVILEGES ON ALL SEQUENCES IN SCHEMA public TO admin_clinica;

GRANT SELECT ON mascotas, duenos, veterinarios, citas, v_mascotas_vacunacion_pendiente TO recepcion_clinica;
GRANT INSERT, UPDATE ON citas TO recepcion_clinica;
GRANT USAGE, SELECT ON SEQUENCE citas_id_seq TO recepcion_clinica;

GRANT SELECT ON mascotas, duenos, citas, vacunas_aplicadas, inventario_vacunas, vet_atiende_mascota, v_mascotas_vacunacion_pendiente TO veterinario_clinica;
GRANT INSERT, UPDATE ON citas, vacunas_aplicadas TO veterinario_clinica;
GRANT USAGE, SELECT ON SEQUENCE citas_id_seq, vacunas_aplicadas_id_seq TO veterinario_clinica;

REVOKE ALL ON historial_movimientos FROM veterinario_clinica;
REVOKE ALL ON alertas              FROM veterinario_clinica;