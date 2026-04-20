from fastapi import FastAPI, HTTPException, Header, Depends
from pydantic import BaseModel
import redis
import json
from typing import Optional
from base_datos import obtener_conexion, cerrar_conexion

app = FastAPI(title="API Clínica Veterinaria Segura")

redis_client = redis.Redis(host='localhost', port=6379, db=0, decode_responses=True)

CACHE_KEY_VACUNAS = "vacunas_pendientes_global"

TTL_SEGUNDOS = 60 

class AplicarVacunaRequest(BaseModel):
    mascota_id: int
    vacuna_id: int
    costo: float

def obtener_contexto_usuario(
    x_rol: str = Header(default="recepcion"), 
    x_vet_id: Optional[int] = Header(default=None)
):
    return {"rol": x_rol, "vet_id": x_vet_id}


@app.get("/mascotas/buscar")
def buscar_mascotas(q: str, contexto: dict = Depends(obtener_contexto_usuario)):
    """
    SUPERFICIE DE ATAQUE 1: Buscador de mascotas.
    Aquí demostramos el Hardening contra SQL Injection.
    """
    conn = None
    cursor = None
    try:
        conn, cursor = obtener_conexion(contexto["rol"], contexto["vet_id"])
        
        query = "SELECT id, nombre, especie FROM mascotas WHERE nombre ILIKE %s"
        valor_seguro = f"%{q}%"
        
        cursor.execute(query, (valor_seguro,))
        mascotas = cursor.fetchall()
        return {"mascotas": mascotas}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cerrar_conexion(conn, cursor)


@app.get("/vacunacion-pendiente")
def listar_vacunacion_pendiente(contexto: dict = Depends(obtener_contexto_usuario)):
    """
    SUPERFICIE A EVALUAR: Integración con Redis.
    Esta es la consulta "cara" que el PDF pide cachear.
    """
   
    llave_cache = f"{CACHE_KEY_VACUNAS}_{contexto['rol']}_{contexto['vet_id']}"
    
    datos_cacheados = redis_client.get(llave_cache)
    
    if datos_cacheados:
        print(f"[CACHE HIT] vacunacion_pendiente leída de Redis. Llave: {llave_cache}")
        return {"fuente": "redis", "datos": json.loads(datos_cacheados)}

    print(f"[CACHE MISS] vacunacion_pendiente no encontrada. Consultando PostgreSQL...")
    conn = None
    cursor = None
    try:
        conn, cursor = obtener_conexion(contexto["rol"], contexto["vet_id"])
        
        cursor.execute("SELECT * FROM v_mascotas_vacunacion_pendiente")
        datos_bd = cursor.fetchall()
        
        redis_client.setex(
            llave_cache, 
            TTL_SEGUNDOS, 
            json.dumps(datos_bd) 
        )
        
        return {"fuente": "postgresql", "datos": datos_bd}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cerrar_conexion(conn, cursor)


@app.post("/vacunas/aplicar")
def aplicar_vacuna(req: AplicarVacunaRequest, contexto: dict = Depends(obtener_contexto_usuario)):
    """
    INVALIDACIÓN DE CACHÉ: Cuando se aplica una vacuna, la vista cambia.
    Debemos borrar el caché para no mostrar datos obsoletos.
    """
    if contexto["rol"] != "veterinario" and contexto["rol"] != "admin":
        raise HTTPException(status_code=403, detail="No tienes permisos para aplicar vacunas")

    conn = None
    cursor = None
    try:
        conn, cursor = obtener_conexion(contexto["rol"], contexto["vet_id"])
        
        query = """
            INSERT INTO vacunas_aplicadas (mascota_id, vacuna_id, veterinario_id, costo_cobrado)
            VALUES (%s, %s, %s, %s) RETURNING id
        """
        vet_asignado = contexto["vet_id"] if contexto["vet_id"] else 1
        
        cursor.execute(query, (req.mascota_id, req.vacuna_id, vet_asignado, req.costo))
        nueva_vacuna_id = cursor.fetchone()["id"]
        
        for key in redis_client.scan_iter(f"{CACHE_KEY_VACUNAS}*"):
            redis_client.delete(key)
        print("[CACHE INVALIDADO] Se aplicó una nueva vacuna, se purgó el caché de Redis.")
        
        return {"mensaje": "Vacuna aplicada exitosamente", "id": nueva_vacuna_id}
        
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))
    finally:
        cerrar_conexion(conn, cursor)