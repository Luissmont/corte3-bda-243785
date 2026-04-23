import os
import json
import redis
from typing import Optional
from fastapi import FastAPI, HTTPException, Header, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
import traceback

from base_datos import obtener_conexion, cerrar_conexion

app = FastAPI(title="API Clínica Veterinaria Segura - UP Chiapas")

origenes_permitidos = [
    os.getenv("NEXT_PUBLIC_API_URL", "http://localhost:3000")
]

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], 
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

REDIS_HOST = os.getenv("REDIS_HOST", "localhost")
REDIS_PORT = int(os.getenv("REDIS_PORT", 6379))

redis_client = redis.Redis(
    host=REDIS_HOST, 
    port=REDIS_PORT, 
    db=0, 
    decode_responses=True
)

CACHE_KEY_BASE = "vacunas_pendientes"
TTL_SEGUNDOS = 60 

class AplicarVacunaRequest(BaseModel):
    mascota_id: int
    vacuna_id: int
    costo: float

_PALABRAS_PERMISO = ("permission", "privilege", "denied", "permiso", "privilegio")

def _clasificar_error(e: Exception) -> HTTPException:
    """Convierte una excepción de BD en el HTTPException adecuado."""
    mensaje = str(e).lower()
    if any(p in mensaje for p in _PALABRAS_PERMISO):
        print(f"[403] Error de permisos detectado: {e}")
        return HTTPException(
            status_code=403,
            detail="Permiso denegado por políticas de la base de datos. "
                   "El rol activo no tiene acceso a este recurso."
        )
    return HTTPException(status_code=500, detail=str(e))

def obtener_contexto_usuario(
    x_rol: str = Header(default="recepcion"), 
    x_vet_id: Optional[int] = Header(default=None)
):
    """
    Extrae la identidad del usuario de los headers. 
    Esto simula un sistema de autenticación real para la evaluación.
    """
    return {"rol": x_rol, "vet_id": x_vet_id}

@app.get("/mascotas/buscar")
def buscar_mascotas(q: str, contexto: dict = Depends(obtener_contexto_usuario)):
    """
    Muestra la búsqueda de mascotas con hardening contra SQL Injection.
    """
    conn = None
    cursor = None
    try:
        conn, cursor = obtener_conexion(contexto["rol"], contexto["vet_id"])
        
        query = "SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE %s"
        termino_seguro = f"%{q}%"
        
        cursor.execute(query, (termino_seguro,))
        resultados = [dict(r) for r in cursor.fetchall()]
        return {"mascotas": resultados}
        
    except Exception as e:
        print("[ERROR en /mascotas/buscar]")
        traceback.print_exc()
        raise _clasificar_error(e)
    finally:
        cerrar_conexion(conn, cursor)


@app.get("/vacunacion-pendiente")
def listar_vacunacion_pendiente(contexto: dict = Depends(obtener_contexto_usuario)):
    """
    Listado de vacunas pendientes con integración de caché Redis y fallback a PostgreSQL.
    """
    llave_cache = f"{CACHE_KEY_BASE}:{contexto['rol']}:{contexto['vet_id']}"

    try:
        datos_cache = redis_client.get(llave_cache)
        if datos_cache:
            print(f"[CACHE HIT] Entregando datos desde Redis: {llave_cache}")
            return {"fuente": "redis", "datos": json.loads(datos_cache)}
    except redis.exceptions.RedisError as redis_err:
        print(f"[ADVERTENCIA] Redis no disponible, fallback a BD: {repr(redis_err)}")

    # ── Consultar PostgreSQL ──────────────────────────────────────────────────
    print(f"[CACHE MISS] Consultando base de datos para: {llave_cache}")
    conn = None
    cursor = None
    try:
        conn, cursor = obtener_conexion(contexto["rol"], contexto["vet_id"])

        cursor.execute("SELECT * FROM v_mascotas_vacunacion_pendiente")
        datos_bd = [dict(r) for r in cursor.fetchall()]

        try:
            redis_client.setex(llave_cache, TTL_SEGUNDOS, json.dumps(datos_bd))
        except redis.exceptions.RedisError as redis_err:
            print(f"[ADVERTENCIA] No se pudo guardar en Redis: {repr(redis_err)}")

        return {"fuente": "postgresql", "datos": datos_bd}

    except Exception as e:
        print("[ERROR en /vacunacion-pendiente]")
        traceback.print_exc()
        raise _clasificar_error(e)
    finally:
        cerrar_conexion(conn, cursor)



@app.post("/vacunas/aplicar")
def aplicar_vacuna(req: AplicarVacunaRequest, contexto: dict = Depends(obtener_contexto_usuario)):
    """
    Aplica una vacuna e invalida el caché de Redis para mantener la integridad.
    """
    if contexto["rol"] not in ["veterinario", "admin"]:
        raise HTTPException(status_code=403, detail="No autorizado para registrar vacunas")

    conn = None
    cursor = None
    try:
        conn, cursor = obtener_conexion(contexto["rol"], contexto["vet_id"])
        
        query = """
            INSERT INTO vacunas_aplicadas (mascota_id, vacuna_id, veterinario_id, costo_cobrado)
            VALUES (%s, %s, %s, %s) RETURNING id
        """
        id_veterinario = contexto["vet_id"] if contexto["vet_id"] else 1
        
        cursor.execute(query, (req.mascota_id, req.vacuna_id, id_veterinario, req.costo))
        id_nuevo = cursor.fetchone()["id"]
        
        for key in redis_client.scan_iter(f"{CACHE_KEY_BASE}*"):
            redis_client.delete(key)
        print("[INVALIDACIÓN] Caché de vacunas purgado por actualización de datos.")
        
        return {"mensaje": "Registro exitoso", "id": id_nuevo}
        
    except Exception as e:
        traceback.print_exc()
        raise _clasificar_error(e)
    finally:
        cerrar_conexion(conn, cursor)

if __name__ == "__main__":
    import uvicorn
    host = os.getenv("API_HOST", "127.0.0.1")
    port = int(os.getenv("API_PORT", 8000))
    uvicorn.run(app, host=host, port=port)