import os
import psycopg
from psycopg.rows import dict_row
from dotenv import load_dotenv

load_dotenv(dotenv_path="../.env")

DB_URL = (
    f"postgresql://{os.getenv('DB_USER')}:{os.getenv('POSTGRES_PASSWORD')}"
    f"@{os.getenv('DB_HOST')}:{os.getenv('DB_PORT')}/{os.getenv('DB_NAME')}"
)

def obtener_conexion(rol_usuario: str, vet_id: int = None):
    conn = psycopg.connect(DB_URL)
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
                cursor.execute("SET LOCAL app.current_vet_id = %s;", (vet_id,))
                
    except Exception as e:
        conn.rollback()
        conn.close()
        raise e
        
    return conn, cursor

def cerrar_conexion(conn, cursor):
    if cursor:
        cursor.close()
    if conn:
        conn.commit()
        conn.close()