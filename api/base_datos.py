import os
import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv

load_dotenv(dotenv_path="../.env", override=True)

_DB_USER     = (os.getenv("DB_USER") or "").strip()
_DB_PASSWORD = (os.getenv("POSTGRES_PASSWORD") or "").strip()
_DB_HOST     = (os.getenv("DB_HOST") or "localhost").strip()
_DB_PORT     = int((os.getenv("DB_PORT") or "5432").strip())
_DB_NAME     = (os.getenv("DB_NAME") or "clinica_vet").strip()

print(f"[DB] Conectando a {_DB_HOST}:{_DB_PORT}/{_DB_NAME} como {_DB_USER}")

def obtener_conexion(rol_usuario: str, vet_id: int = None):
    conn = psycopg.connect(
        host=_DB_HOST,
        port=_DB_PORT,
        dbname=_DB_NAME,
        user=_DB_USER,
        password=_DB_PASSWORD,
        connect_timeout=5,
    )
    conn.autocommit = False 
    cursor = conn.cursor(row_factory=dict_row)
    
    try:
        if rol_usuario == "admin":
            cursor.execute("SET ROLE admin_clinica;")
        elif rol_usuario == "recepcion":
            cursor.execute("SET ROLE recepcion_clinica;")
        elif rol_usuario == "veterinario":
            cursor.execute("SET ROLE veterinario_clinica;")
            
            if vet_id is not None:
                cursor.execute("SELECT set_config('app.current_vet_id', %s, true);", (str(vet_id),))
                
    except Exception as e:
        conn.rollback()
        conn.close()
        raise e
        
    return conn, cursor

def cerrar_conexion(conn, cursor):
    """Cierra el cursor y la conexión de forma segura."""
    if cursor:
        cursor.close()
    if conn:
        if conn.info.transaction_status == psycopg.pq.TransactionStatus.INERROR:
            conn.rollback()
        else:
            conn.commit()
        conn.close()