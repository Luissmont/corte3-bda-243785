ALTER TABLE mascotas          ENABLE ROW LEVEL SECURITY;
ALTER TABLE mascotas          FORCE  ROW LEVEL SECURITY;

ALTER TABLE citas             ENABLE ROW LEVEL SECURITY;
ALTER TABLE citas             FORCE  ROW LEVEL SECURITY;

ALTER TABLE vacunas_aplicadas ENABLE ROW LEVEL SECURITY;
ALTER TABLE vacunas_aplicadas FORCE  ROW LEVEL SECURITY;

ALTER VIEW v_mascotas_vacunacion_pendiente SET (security_invoker = on);

CREATE POLICY admin_all_mascotas ON mascotas FOR ALL TO admin_clinica USING (true);
CREATE POLICY admin_all_citas ON citas FOR ALL TO admin_clinica USING (true);
CREATE POLICY admin_all_vacunas ON vacunas_aplicadas FOR ALL TO admin_clinica USING (true);

CREATE POLICY recepcion_all_mascotas ON mascotas FOR ALL TO recepcion_clinica USING (true);
CREATE POLICY recepcion_all_citas ON citas FOR ALL TO recepcion_clinica USING (true);

CREATE POLICY vet_sus_mascotas ON mascotas FOR ALL TO veterinario_clinica
USING (
    id IN (
        SELECT mascota_id FROM vet_atiende_mascota 
        WHERE vet_id = current_setting('app.current_vet_id', true)::integer
    )
);

CREATE POLICY vet_sus_citas ON citas FOR ALL TO veterinario_clinica
USING (veterinario_id = current_setting('app.current_vet_id', true)::integer);

CREATE POLICY vet_sus_vacunas ON vacunas_aplicadas FOR ALL TO veterinario_clinica
USING (
    mascota_id IN (
        SELECT mascota_id FROM vet_atiende_mascota 
        WHERE vet_id = current_setting('app.current_vet_id', true)::integer
    )
);