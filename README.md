# Documento de  decisiones de diseño

## Pregunta 1 — Política RLS en la tabla "mascotas"

Se aplicaron tres políticas. La que realmente restringe al veterinario es esta:

```sql
CREATE POLICY vet_sus_mascotas ON mascotas FOR ALL TO veterinario_clinica
USING (
    id IN (
        SELECT mascota_id FROM vet_atiende_mascota
        WHERE vet_id = current_setting('app.current_vet_id', true)::integer
    )
);
```

Lo que hace es que cada vez que el veterinario hace un `SELECT` (o cualquier otra operacion) sobre `mascotas`, postgre evalua esa condicion automaticamente. Solo deja pasar las filas cuyo `id` esté en la tabla de asignaciones `vet_atiende_mascota` para el veterinario que esta activo en esa sesión, si la mascota no está asignada a él, postgre la filtra como si no existiera, sin lanzar ningun error.

El admin y recepción tienen politicas separadas con `USING (true)` que simplemente deja pasar todo.

## Pregunta 2 — Vector de ataque en la identificacion del veterinario

La estrategia usada es `current_setting('app.current_vet_id', true)`, una variable de sesión que el backend inyecta con

```python
cursor.execute("SELECT set_config('app.current_vet_id', %s, true);", (str(vet_id),))
```

El vector de ataque: si alguien pudiera hacer una peticion al backend con un header `X-Vet-Id` falso (por ejemplo, mandar `X-Vet-Id: 2` cuando en realidad es el veterinario 1), el backend lo tomaria y configuraria la sesión con ese ID, dandole acceso a las mascotas de otro veterinario.

¿El sistema lo previene? Parcialmente. En esta entreg el sistema confia en los headers porque simula autenticacion (el enunciado lo permite explicitamente). En produccion, el `vet_id` no vendria de un header sino de un token JWT validado en el servidor, donde el usuario no podria modificarlo. El backend nunca debe confiar en un dato que el cliente pueda alterar libremente.
Basicamente por esta vez solo manejamos las autorizaciones sin autenticaciones, pero es mas que nada por el escenario planteado, no porque esa sea la practica a nivel profesional.

## Pregunta 3 — SECURITY DEFINER

No se uso `SECURITY DEFINER` en ningún procedimiento o funcion del proyecto.
El procedimiento `sp_agendar_cita` y la funcion `fn_total_facturado` usan `LANGUAGE plpgsql` sin ese modificador, lo que significa que se ejecutan con los permisos del usuario que los llama, no con los del dueño. Esto no fue necesario porque las tablas que tocan (`citas`, `vacunas_aplicadas`) ya tienen los permisos correctos otorgados directamente a cada rol. Agregar `SECURITY DEFINER` hubiera introducido un riesgo de escalada sin ningún beneficio en este diseño.

## Pregunta 4 — TTL del cache Redis

El TTL configurado es 60 segundos (`TTL_SEGUNDOS = 60` en `api/main.py`).

Elegi ese valor porque los datos de vacunacion pendiente no cambian en tiempo real. Un minuto es suficiente para que una consulta reciente siga siendo válida, reduciendo la carga en la base de datos para consultas repetidas en ese lapso.

Si fuera demasiado bajo (ej. 5 segundos): el cache casi nunca llegaría a usarse, casi todas las consultas irian directo a PostgreSQL y el Redis serviria de poco.
Si fuera demasiado alto (ej. 1 hora): si se aplica una vacuna nueva, la siguiente consulta seguiria mostrando esa mascota como pendiente durante toda una hora, dando informacion incorrecta. Por eso tambien se implemento invalidación activa: cuando se registra una vacuna vía `POST /vacunas/aplicar`, el sistema borra todas las llaves del cache inmediatamente, sin esperar que el TTL expire.

## Pregunta 5 — Línea crítica contra SQL Injection

Archivo: `api/main.py` · Líneas 78–81

```python
# línea 78
query = "SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE %s"
# línea 79
termino_seguro = f"%{q}%"
# línea 81
cursor.execute(query, (termino_seguro,))
```

La línea crítica es la **81**: `cursor.execute(query, (termino_seguro,))`.

Lo que protege: el valor que manda el usuario (el parámetro `q` de la URL) nunca se pega directamente al texto SQL. En su lugar, se pasa como segundo argumento de `execute()`, separado de la consulta, el driver psycopg (v3) se encarga de escapar cualquier caracter especial antes de enviarlo a postgreL, si alguien manda `' OR '1'='1`, eso llega a la base de datos como un string literal de búsqueda, no como código SQL. El ataque no tiene ningún efecto.

## Pregunta 6 — Operaciones que se rompen si se revocan todos los permisos del veterinario excepto `SELECT` en mascotas

1.Registrar una vacuna aplicada — `POST /vacunas/aplicar` hace un `INSERT INTO vacunas_aplicadas`. Sin el permiso de `INSERT` en esa tabla, la operación falla con un error de permisos.

2.Agendar una cita — El procedimiento `sp_agendar_cita` hace un `INSERT INTO citas`. Sin `INSERT` en `citas`, el veterinario no puede crear ninguna cita, ni para sus propias mascotas.

3.Ver la lista de vacunación pendiente — El endpoint `/vacunacion-pendiente` consulta la vista `v_mascotas_vacunacion_pendiente`. Sin `SELECT` en esa vista (y en `inventario_vacunas` que la vista usa internamente), la consulta falla. El módulo principal de monitoreo de salud deja de funcionar para ese rol.
