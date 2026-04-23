# Cuaderno de Ataques — Corte 3 BDA

## Seccion 1: Ataques de SQL Injection

El endpoint probado en los tres ataques es `GET /mascotas/buscar?q=<input>`, accesible desde la Pantalla 2 del frontend (campo de texto "Busqueda de mascotas"). El parametro `q` es el unico punto donde el sistema recibe texto libre del usuario y lo envia a la base de datos.

La linea de codigo que neutraliza los tres ataques es la misma:

Archivo: `api/main.py`, linea 81

```python
cursor.execute("SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE %s", (termino_seguro,))
```

El valor de `q` nunca se concatena al texto SQL. Se pasa como segundo argumento de `execute()`, separado de la consulta. El driver psycopg v3 lo serializa como valor parametrizado antes de enviarlo a PostgreSQL, haciendo imposible que se interprete como codigo.

### Ataque 1: Quote-escape clasico

Input: `' OR '1'='1`

Este ataque intenta cerrar la cadena de busqueda con una comilla y agregar una condicion siempre verdadera (`OR '1'='1`) para que la consulta devuelva todas las filas de la tabla, sin importar el nombre buscado.

La consulta que el atacante espera generar seria:
```sql
SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE '' OR '1'='1'
```

Lo que realmente llega a PostgreSQL:
```sql
SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE $1
-- con $1 = "' OR '1'='1" como string literal
```

Log del sistema al procesar el ataque:

```
[20:30:43.615] Ataque: Quote-escape
  Input   : ' OR '1'='1
  Status  : 200
  Latencia: 109.9ms
  Body    : {'mascotas': []}
```

El servidor respondio HTTP 200 con lista vacia. La condicion OR nunca se evaluo. PostgreSQL busco mascotas cuyo nombre coincidiera con el texto literal `' OR '1'='1` y no encontro ninguna.

Defensa: `api/main.py` linea 81. El placeholder `%s` es tratado por psycopg como un parametro de consulta preparada, nunca como fragmento de SQL.

### Ataque 2: Stacked query con DROP TABLE

Input: `'; DROP TABLE mascotas; --`

Este ataque intenta terminar la consulta actual con `;` e inyectar una segunda sentencia que elimine completamente la tabla `mascotas`. Los guiones al final comentan cualquier resto de la consulta original.

La sentencia que el atacante espera generar:
```sql
SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE ''; DROP TABLE mascotas; --'
```

Lo que realmente llega a PostgreSQL:
```sql
SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE $1
-- con $1 = "'; DROP TABLE mascotas; --" como string literal
```

Log del sistema:

```
[20:30:43.667] Ataque: Stacked query
  Input   : '; DROP TABLE mascotas; --
  Status  : 200
  Latencia: 52.2ms
  Body    : {'mascotas': []}
```

Lista vacia. La tabla `mascotas` siguio existiendo y funcionando con normalidad despues del ataque. psycopg v3 no permite multiples sentencias en una sola llamada a `execute()`, y el punto y coma tampoco llega como separador de sentencias SQL sino como caracter de busqueda.

Defensa: `api/main.py` linea 81. Mismo mecanismo que el ataque anterior.

### Ataque 3: UNION-based para extraer datos internos

Input: `' UNION SELECT table_name, table_name, table_name FROM information_schema.tables --`

Este ataque intenta agregar una segunda consulta con `UNION` para extraer los nombres de todas las tablas del sistema de informacion de PostgreSQL, lo que revelaria la estructura interna de la base de datos.

La consulta que el atacante espera generar:
```sql
SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE ''
UNION SELECT table_name, table_name, table_name FROM information_schema.tables --'
```

Lo que realmente llega a PostgreSQL:
```sql
SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE $1
-- con $1 = "' UNION SELECT table_name..." como string literal
```

Log del sistema:

```
[20:30:43.713] Ataque: UNION-based
  Input   : ' UNION SELECT table_name, table_name, table_name FROM information_schema.tables --
  Status  : 200
  Latencia: 45.9ms
  Body    : {'mascotas': []}
```

Lista vacia. No se filtro ningun nombre de tabla ni dato del sistema. El texto completo incluyendo `UNION`, `SELECT` y los guiones llego a PostgreSQL como un valor de busqueda ILIKE sin ninguna capacidad de ejecucion.

Defensa: `api/main.py` linea 81. No existe ninguna ruta por la que el contenido de `$1` pueda convertirse en codigo SQL ejecutable cuando va parametrizado.

## Seccion 2: Demostracion de RLS en accion

La base de datos contiene 10 mascotas asignadas a tres veterinarios mediante la tabla `vet_atiende_mascota`. Se consulto el mismo endpoint `GET /mascotas/buscar?q=` (busqueda vacia, que devuelve todo lo visible) con tres identidades distintas de manera consecutiva.

Log de las consultas ejecutadas:

```
[20:30:43.821] Dr. Lopez  (ID=1) | status=200 | total=3
  Mascotas: ['Firulais', 'Toby', 'Max']

[20:30:43.863] Dra. Garcia (ID=2) | status=200 | total=3
  Mascotas: ['Misifú', 'Luna', 'Dante']

[20:30:43.909] Dr. Mendez  (ID=3) | status=200 | total=4
  Mascotas: ['Rocky', 'Pelusa', 'Coco', 'Mango']

[20:30:44.030] Admin | status=200 | total=10
  Mascotas: ['Firulais', 'Misifú', 'Rocky', 'Luna', 'Toby', 'Pelusa', 'Max', 'Coco', 'Dante', 'Mango']
```

Cada veterinario consulto exactamente las mismas condiciones y obtuvo un subconjunto diferente. El administrador ve las diez. Ningun veterinario recibio un error, simplemente PostgreSQL filtra las filas invisibles antes de devolverlas.

La politica responsable de este comportamiento es `vet_sus_mascotas`, definida en `backend/05_rls.sql`:

```sql
CREATE POLICY vet_sus_mascotas ON mascotas FOR ALL TO veterinario_clinica
USING (
    id IN (
        SELECT mascota_id FROM vet_atiende_mascota
        WHERE vet_id = current_setting('app.current_vet_id', true)::integer
    )
);
```

PostgreSQL evalua esa condicion fila por fila antes de incluirla en el resultado. El valor de `app.current_vet_id` lo inyecta el backend al inicio de cada conexion mediante `SELECT set_config('app.current_vet_id', %s, true)` en `base_datos.py` linea 37.

## Seccion 3: Demostracion de cache Redis

Key usada: `vacunas_pendientes:<rol>:<vet_id>`

Ejemplo para el rol admin: `vacunas_pendientes:admin:None`

TTL configurado: 60 segundos. Se eligio ese valor porque los datos de vacunacion no cambian en tiempo real, un minuto es suficiente para reducir consultas repetidas a la base de datos sin arriesgar que la informacion quede desactualizada por demasiado tiempo. Cuando se aplica una vacuna antes de que expire el TTL, el sistema invalida el cache activamente sin esperar.

Log completo de la demostracion con timestamps:

```
[20:30:47.116] Consulta 1 | fuente=postgresql | registros=51 | latencia=3086.2ms
[20:30:47.442] Consulta 2 | fuente=redis      | registros=51 | latencia=25.8ms
[20:30:47.749] Consulta 3 | fuente=redis      | registros=51 | latencia=6.1ms

[20:30:48.050] POST /vacunas/aplicar (invalida cache)
  status=200 | body={'mensaje': 'Registro exitoso', 'id': 10}

[20:30:48.888] Consulta post-invalidacion | fuente=postgresql | registros=50 | latencia=63.6ms
```

La primera consulta no tiene cache, va a PostgreSQL y tarda 3086ms (incluye el tiempo de reconexion inicial del pool). La segunda y tercera consulta vienen de Redis y tardan 25ms y 6ms respectivamente, demostrando el beneficio del cache en lecturas repetidas.

Despues del POST de aplicacion de vacuna, el sistema ejecuta:

```python
for key in redis_client.scan_iter(f"{CACHE_KEY_BASE}*"):
    redis_client.delete(key)
print("[INVALIDACION] Cache de vacunas purgado por actualizacion de datos.")
```

Esto elimina todas las llaves del patron `vacunas_pendientes:*` sin importar el rol o el vet_id. La siguiente consulta vuelve a ir a PostgreSQL y devuelve 50 registros (uno menos que antes, porque la vacuna recien aplicada ya no aparece como pendiente), confirmando que la invalidacion funciono y los datos son correctos.
