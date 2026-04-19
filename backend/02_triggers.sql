CREATE OR REPLACE FUNCTION fn_trg_registrar_historial_cita()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    INSERT INTO historial_movimientos (tipo, referencia_id, descripcion)
    VALUES (
        'NUEVA_CITA',
        NEW.id,
        'Cita agendada para mascota ID ' || NEW.mascota_id || ' con veterinario ID ' || NEW.veterinario_id
    );
    RETURN NEW;
END;
$$;