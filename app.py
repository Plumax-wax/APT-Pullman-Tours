"""
APT | Autobuses Pullman Tours: API (Flask)

Variables de entorno (Render -> Environment):
  DATABASE_URL     Cadena de conexión PostgreSQL (Render Postgres, Neon, Supabase...).
                   Si no existe, usa SQLite local (SOLO para pruebas: en Render se borra).
  ADMIN_TOKEN      Clave para las rutas de administración (clientes y reservas).
                   Si está vacía, esas rutas quedan abiertas (no recomendado).
  ALLOWED_ORIGINS  Dominios permitidos separados por coma, ej.
                   https://tu-sitio.netlify.app,https://usuario.github.io
                   Si está vacía, permite cualquiera (*).

Inicio en Render:  gunicorn app:app
"""
import json
import logging
import os
import re
import secrets
import sqlite3
from contextlib import contextmanager
from datetime import datetime
from zoneinfo import ZoneInfo

from flask import Flask, jsonify, request
from flask_cors import CORS
from werkzeug.exceptions import HTTPException

logging.basicConfig(level=logging.INFO)
log = logging.getLogger("apt")

app = Flask(__name__)
app.json.ensure_ascii = False

DATABASE_URL = os.environ.get("DATABASE_URL", "").strip()
USAR_PG = DATABASE_URL.startswith(("postgres://", "postgresql://"))
SQLITE_PATH = os.environ.get("SQLITE_PATH", "apt.db")
ADMIN_TOKEN = os.environ.get("ADMIN_TOKEN", "").strip()
ORIGENES = [o.strip() for o in os.environ.get("ALLOWED_ORIGINS", "").split(",") if o.strip()]

if USAR_PG:
    import psycopg2
    import psycopg2.extras
else:
    log.warning("DATABASE_URL no definida: usando SQLite local (los datos NO persisten en Render).")
if not ADMIN_TOKEN:
    log.warning("ADMIN_TOKEN no definido: las rutas de administración están ABIERTAS.")

CORS(app,
     resources={r"/api/*": {"origins": ORIGENES or "*"}},
     allow_headers=["Content-Type", "X-Admin-Token"],
     methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"])

# ------------------------------------------------------------------ catálogo / precios
DESTINOS = {
    "Valle de Bravo": 1500, "Taxco": 850, "Puebla": 700,
    "Acapulco": 2300, "Sierra Tarahumara": 16000, "Machu Picchu": 34000,
}
HABITACIONES = {"sencilla": 1.00, "doble": 1.15, "suite": 1.35}
SERVICIOS = {"alimentos": 450, "hospedaje": 800, "tours": 350}
CUPON_VALIDO = "APT-VIP-10"
TZ = ZoneInfo("America/Mexico_City")

RE_NOMBRE = re.compile(r"^[A-Za-zÁÉÍÓÚáéíóúÑñÜü\s]{2,100}$")
RE_CORREO = re.compile(r"^[A-Za-z0-9._-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+$")
RE_TEL = re.compile(r"^\d{10}$")
RE_FOLIO = re.compile(r"^APT-\d{6}-[A-F0-9]{6}$")


def hoy():
    return datetime.now(TZ).date()


def calcular_total(destino, pasajeros, habitacion="sencilla", extras=None, cupon=""):
    extras = extras or {}
    base = DESTINOS[destino] * pasajeros
    factor = HABITACIONES.get(str(habitacion).lower(), 1.0)
    suma_extras = sum(c for k, c in SERVICIOS.items() if extras.get(k))
    subtotal = base * factor + suma_extras
    descuento = round(subtotal * 0.10, 2) if str(cupon or "").strip().upper() == CUPON_VALIDO else 0
    return round(subtotal - descuento, 2)


# ------------------------------------------------------------------ base de datos
@contextmanager
def db():
    if USAR_PG:
        conn = psycopg2.connect(DATABASE_URL)
    else:
        conn = sqlite3.connect(SQLITE_PATH)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA foreign_keys = ON")
    try:
        yield conn
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()


def _sql(sql):
    return sql.replace("?", "%s") if USAR_PG else sql


def _cursor(conn):
    return conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) if USAR_PG else conn.cursor()


def consultar(conn, sql, params=()):
    cur = _cursor(conn)
    cur.execute(_sql(sql), params)
    return [dict(f) for f in cur.fetchall()]


def uno(conn, sql, params=()):
    filas = consultar(conn, sql, params)
    return filas[0] if filas else None


def ejecutar(conn, sql, params=()):
    cur = _cursor(conn)
    cur.execute(_sql(sql), params)
    return cur.rowcount


def insertar(conn, sql, params=()):
    cur = _cursor(conn)
    if USAR_PG:
        cur.execute(_sql(sql) + " RETURNING id", params)
        return cur.fetchone()["id"]
    cur.execute(sql, params)
    return cur.lastrowid


def init_db():
    pk = "SERIAL PRIMARY KEY" if USAR_PG else "INTEGER PRIMARY KEY AUTOINCREMENT"
    real = "DOUBLE PRECISION" if USAR_PG else "REAL"
    sentencias = [
        f"""CREATE TABLE IF NOT EXISTS clientes (
                id {pk}, nombre TEXT NOT NULL, correo TEXT NOT NULL,
                telefono TEXT, edad INTEGER NOT NULL)""",
        f"""CREATE TABLE IF NOT EXISTS reservas (
                id {pk},
                id_cliente INTEGER NOT NULL REFERENCES clientes(id) ON DELETE CASCADE,
                destino TEXT NOT NULL, fecha_viaje TEXT NOT NULL,
                num_pasajeros INTEGER NOT NULL, habitacion TEXT DEFAULT 'Sencilla',
                total_pagado {real} NOT NULL DEFAULT 0, cupon TEXT DEFAULT '',
                extras TEXT DEFAULT '{{}}', folio TEXT UNIQUE)""",
        f"""CREATE TABLE IF NOT EXISTS acompanantes (
                id {pk},
                id_reserva INTEGER NOT NULL REFERENCES reservas(id) ON DELETE CASCADE,
                nombre TEXT NOT NULL, edad INTEGER NOT NULL)""",
    ]
    with db() as conn:
        for s in sentencias:
            ejecutar(conn, s)

        # Migración: agrega las columnas que falten en bases creadas con versiones anteriores
        if USAR_PG:
            ejecutar(conn, "ALTER TABLE clientes ADD COLUMN IF NOT EXISTS telefono TEXT")
            ejecutar(conn, "ALTER TABLE reservas ADD COLUMN IF NOT EXISTS habitacion TEXT DEFAULT 'Sencilla'")
            ejecutar(conn, "ALTER TABLE reservas ADD COLUMN IF NOT EXISTS cupon TEXT DEFAULT ''")
            ejecutar(conn, "ALTER TABLE reservas ADD COLUMN IF NOT EXISTS extras TEXT DEFAULT '{}'")
            ejecutar(conn, "ALTER TABLE reservas ADD COLUMN IF NOT EXISTS folio TEXT")
        else:
            def columnas(tabla):
                return {f["name"] for f in consultar(conn, f"PRAGMA table_info({tabla})")}

            if "telefono" not in columnas("clientes"):
                ejecutar(conn, "ALTER TABLE clientes ADD COLUMN telefono TEXT")
            cols = columnas("reservas")
            if "habitacion" not in cols:
                ejecutar(conn, "ALTER TABLE reservas ADD COLUMN habitacion TEXT DEFAULT 'Sencilla'")
            if "cupon" not in cols:
                ejecutar(conn, "ALTER TABLE reservas ADD COLUMN cupon TEXT DEFAULT ''")
            if "extras" not in cols:
                ejecutar(conn, "ALTER TABLE reservas ADD COLUMN extras TEXT DEFAULT '{}'")
            if "folio" not in cols:
                ejecutar(conn, "ALTER TABLE reservas ADD COLUMN folio TEXT")

        # Los índices van DESPUÉS de la migración (así existe la columna folio)
        ejecutar(conn, "CREATE UNIQUE INDEX IF NOT EXISTS idx_reservas_folio ON reservas(folio)")
        ejecutar(conn, "CREATE INDEX IF NOT EXISTS idx_reservas_cliente ON reservas(id_cliente)")
        ejecutar(conn, "CREATE INDEX IF NOT EXISTS idx_clientes_correo ON clientes(correo)")


init_db()


# ------------------------------------------------------------------ utilidades de respuesta / auth
def ok(datos=None, mensaje="", codigo=200):
    r = {"estatus": "exito", "mensaje": mensaje}
    if datos is not None:
        r["datos"] = datos
    return jsonify(r), codigo


def err(mensaje, codigo=400):
    return jsonify({"estatus": "error", "mensaje": mensaje, "codigo": codigo}), codigo


def requiere_admin(f):
    from functools import wraps

    @wraps(f)
    def envoltura(*a, **kw):
        if ADMIN_TOKEN:
            enviado = request.headers.get("X-Admin-Token", "")
            if not secrets.compare_digest(enviado.encode(), ADMIN_TOKEN.encode()):
                return err("No autorizado: clave de administrador incorrecta.", 401)
        return f(*a, **kw)
    return envoltura


@app.errorhandler(Exception)
def manejar_error(e):
    if isinstance(e, HTTPException):
        return err(e.description or e.name, e.code)
    log.exception("Error no controlado")
    return err("Error interno del servidor.", 500)


# ------------------------------------------------------------------ validaciones
def a_entero(v):
    try:
        return int(str(v).strip())
    except (TypeError, ValueError):
        return None


def validar_fecha(texto, original=None):
    try:
        f = datetime.strptime(str(texto), "%Y-%m-%d").date()
    except ValueError:
        return "Fecha inválida (AAAA-MM-DD)."
    if f < hoy() and str(texto) != original:
        return "La fecha del viaje no puede ser en el pasado."
    return None


def validar_cliente(d):
    nombre = str(d.get("nombre", "")).strip()
    correo = str(d.get("correo", "")).strip()
    edad = a_entero(d.get("edad"))
    if not RE_NOMBRE.match(nombre):
        return None, "Nombre inválido (solo letras, mínimo 2)."
    if not RE_CORREO.match(correo) or len(correo) > 100:
        return None, "Correo inválido."
    if edad is None or not 18 <= edad <= 120:
        return None, "Edad entre 18 y 120."
    return {"nombre": nombre, "correo": correo, "edad": edad}, None


def nuevo_folio(conn):
    for _ in range(10):
        folio = f"APT-{datetime.now(TZ):%y%m%d}-{secrets.token_hex(3).upper()}"
        if not uno(conn, "SELECT 1 AS x FROM reservas WHERE folio = ?", (folio,)):
            return folio
    raise RuntimeError("No se pudo generar un folio único")


# ------------------------------------------------------------------ rutas públicas
@app.get("/")
@app.get("/api/salud")
def salud():
    return jsonify({"estatus": "exito", "servicio": "APT API", "bd": "postgres" if USAR_PG else "sqlite"})


@app.post("/api/guardar_reserva_completa")
def guardar_reserva_completa():
    d = request.get_json(silent=True) or {}
    nombre = str(d.get("nombre", "")).strip()
    correo = str(d.get("correo", "")).strip()
    telefono = str(d.get("telefono", "")).strip()
    edad = a_entero(d.get("edad"))
    destino = str(d.get("destino", "")).strip()
    fecha = str(d.get("fecha", "")).strip()
    pasajeros = a_entero(d.get("pasajeros"))
    habitacion = str(d.get("habitacion", "Sencilla")).strip()
    extras = d.get("extras") if isinstance(d.get("extras"), dict) else {}
    cupon = str(d.get("cupon", "")).strip().upper()
    acomp = d.get("acompanantes") if isinstance(d.get("acompanantes"), list) else []

    if not RE_NOMBRE.match(nombre):
        return err("Nombre inválido (solo letras).")
    if not RE_CORREO.match(correo) or len(correo) > 100:
        return err("Correo inválido.")
    if not RE_TEL.match(telefono):
        return err("El teléfono debe tener 10 dígitos.")
    if edad is None or not 18 <= edad <= 120:
        return err("Edad entre 18 y 120.")
    if destino not in DESTINOS:
        return err("Destino inválido.")
    e = validar_fecha(fecha)
    if e:
        return err(e)
    if pasajeros is None or not 1 <= pasajeros <= 50:
        return err("Pasajeros entre 1 y 50.")
    if habitacion.lower() not in HABITACIONES:
        return err("Tipo de habitación inválido.")
    if cupon and cupon != CUPON_VALIDO:
        return err("Cupón inválido.")
    if len(acomp) > pasajeros - 1:
        return err("Demasiados acompañantes para el número de pasajeros.")

    lista_acomp = []
    for a in acomp:
        n = str(a.get("nombre", "")).strip() if isinstance(a, dict) else ""
        ed = a_entero(a.get("edad")) if isinstance(a, dict) else None
        if not RE_NOMBRE.match(n) or ed is None or not 1 <= ed <= 120:
            return err("Datos de acompañantes inválidos.")
        lista_acomp.append((n, ed))

    total = calcular_total(destino, pasajeros, habitacion, extras, cupon)
    extras_limpios = {k: bool(extras.get(k)) for k in SERVICIOS}

    with db() as conn:
        existente = uno(conn, "SELECT id FROM clientes WHERE lower(correo) = lower(?)", (correo,))
        if existente:
            id_cliente = existente["id"]
            ejecutar(conn, "UPDATE clientes SET nombre = ?, telefono = ?, edad = ? WHERE id = ?",
                     (nombre, telefono, edad, id_cliente))
        else:
            id_cliente = insertar(conn, "INSERT INTO clientes (nombre, correo, telefono, edad) VALUES (?, ?, ?, ?)",
                                  (nombre, correo, telefono, edad))
        folio = nuevo_folio(conn)
        id_reserva = insertar(
            conn,
            """INSERT INTO reservas (id_cliente, destino, fecha_viaje, num_pasajeros, habitacion,
                                     total_pagado, cupon, extras, folio)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)""",
            (id_cliente, destino, fecha, pasajeros, habitacion.capitalize(), total, cupon,
             json.dumps(extras_limpios), folio))
        for n, ed in lista_acomp:
            ejecutar(conn, "INSERT INTO acompanantes (id_reserva, nombre, edad) VALUES (?, ?, ?)",
                     (id_reserva, n, ed))

    return ok({"id_cliente": id_cliente, "id_reserva": id_reserva, "folio": folio, "total": total},
              "Reserva guardada", 201)


@app.get("/api/validar_folio/<folio>")
def validar_folio(folio):
    folio = folio.strip().upper()
    if not RE_FOLIO.match(folio):
        return err("Formato de folio inválido.", 400)
    with db() as conn:
        r = uno(conn,
                """SELECT r.folio, c.nombre AS nombre_cliente, r.destino, r.fecha_viaje,
                          r.num_pasajeros, r.total_pagado
                   FROM reservas r JOIN clientes c ON c.id = r.id_cliente
                   WHERE r.folio = ?""", (folio,))
    if not r:
        return err("El folio no existe.", 404)
    return ok(r)


# ------------------------------------------------------------------ rutas de administración
@app.get("/api/clientes")
@requiere_admin
def listar_clientes():
    with db() as conn:
        filas = consultar(conn, """
            SELECT c.id, c.nombre, c.correo, c.edad,
                   r.id AS id_reserva, r.destino, r.fecha_viaje, r.num_pasajeros, r.total_pagado
            FROM clientes c LEFT JOIN reservas r ON r.id_cliente = c.id
            ORDER BY c.id, r.id""")
    return ok(filas)


@app.post("/api/clientes")
@requiere_admin
def crear_cliente():
    limpio, e = validar_cliente(request.get_json(silent=True) or {})
    if e:
        return err(e)
    with db() as conn:
        if uno(conn, "SELECT 1 AS x FROM clientes WHERE lower(correo) = lower(?)", (limpio["correo"],)):
            return err("Ya existe un cliente con ese correo.", 409)
        nuevo = insertar(conn, "INSERT INTO clientes (nombre, correo, edad) VALUES (?, ?, ?)",
                         (limpio["nombre"], limpio["correo"], limpio["edad"]))
    return ok({"id": nuevo}, "Cliente creado", 201)


@app.put("/api/clientes/<int:id_cliente>")
@requiere_admin
def actualizar_cliente(id_cliente):
    limpio, e = validar_cliente(request.get_json(silent=True) or {})
    if e:
        return err(e)
    with db() as conn:
        if not uno(conn, "SELECT 1 AS x FROM clientes WHERE id = ?", (id_cliente,)):
            return err("Cliente no encontrado.", 404)
        if uno(conn, "SELECT 1 AS x FROM clientes WHERE lower(correo) = lower(?) AND id <> ?",
               (limpio["correo"], id_cliente)):
            return err("Ya existe otro cliente con ese correo.", 409)
        ejecutar(conn, "UPDATE clientes SET nombre = ?, correo = ?, edad = ? WHERE id = ?",
                 (limpio["nombre"], limpio["correo"], limpio["edad"], id_cliente))
    return ok({"id": id_cliente}, "Cliente actualizado")


@app.delete("/api/clientes/<int:id_cliente>")
@requiere_admin
def eliminar_cliente(id_cliente):
    with db() as conn:
        if not ejecutar(conn, "DELETE FROM clientes WHERE id = ?", (id_cliente,)):
            return err("Cliente no encontrado.", 404)
    return ok(None, "Cliente y sus reservas eliminados")


@app.get("/api/reservas")
@requiere_admin
def listar_reservas():
    with db() as conn:
        filas = consultar(conn, """
            SELECT r.id, c.nombre AS nombre_cliente, r.destino, r.fecha_viaje,
                   r.num_pasajeros, r.total_pagado, r.folio
            FROM reservas r JOIN clientes c ON c.id = r.id_cliente
            ORDER BY r.id DESC""")
    return ok(filas)


def validar_viaje(d, fecha_original=None):
    destino = str(d.get("destino", "")).strip()
    pasajeros = a_entero(d.get("num_pasajeros"))
    cupon = str(d.get("cupon", "")).strip().upper()
    if destino not in DESTINOS:
        return None, "Destino inválido."
    e = validar_fecha(d.get("fecha_viaje"), fecha_original)
    if e:
        return None, e
    if pasajeros is None or not 1 <= pasajeros <= 50:
        return None, "Pasajeros entre 1 y 50."
    if cupon and cupon != CUPON_VALIDO:
        return None, "Cupón inválido."
    total = calcular_total(destino, pasajeros, "sencilla", {}, cupon)  # el total siempre lo calcula el servidor
    return {"destino": destino, "fecha": str(d.get("fecha_viaje")), "pax": pasajeros,
            "cupon": cupon, "total": total}, None


@app.post("/api/reservas")
@requiere_admin
def crear_reserva():
    d = request.get_json(silent=True) or {}
    id_cliente = a_entero(d.get("id_cliente"))
    v, e = validar_viaje(d)
    if e:
        return err(e)
    with db() as conn:
        if id_cliente is None or not uno(conn, "SELECT 1 AS x FROM clientes WHERE id = ?", (id_cliente,)):
            return err("Cliente no encontrado.", 404)
        folio = nuevo_folio(conn)
        nuevo = insertar(
            conn,
            """INSERT INTO reservas (id_cliente, destino, fecha_viaje, num_pasajeros, total_pagado, cupon, folio)
               VALUES (?, ?, ?, ?, ?, ?, ?)""",
            (id_cliente, v["destino"], v["fecha"], v["pax"], v["total"], v["cupon"], folio))
    return ok({"id": nuevo, "folio": folio, "total": v["total"]}, "Reserva creada", 201)


@app.put("/api/reservas/<int:id_reserva>")
@requiere_admin
def actualizar_reserva(id_reserva):
    d = request.get_json(silent=True) or {}
    with db() as conn:
        actual = uno(conn, "SELECT fecha_viaje FROM reservas WHERE id = ?", (id_reserva,))
        if not actual:
            return err("Reserva no encontrada.", 404)
        v, e = validar_viaje(d, actual["fecha_viaje"])
        if e:
            return err(e)
        ejecutar(conn,
                 """UPDATE reservas SET destino = ?, fecha_viaje = ?, num_pasajeros = ?,
                                        total_pagado = ?, cupon = ? WHERE id = ?""",
                 (v["destino"], v["fecha"], v["pax"], v["total"], v["cupon"], id_reserva))
    return ok({"id": id_reserva, "total": v["total"]}, "Reserva actualizada")


@app.delete("/api/reservas/<int:id_reserva>")
@requiere_admin
def eliminar_reserva(id_reserva):
    with db() as conn:
        if not ejecutar(conn, "DELETE FROM reservas WHERE id = ?", (id_reserva,)):
            return err("Reserva no encontrada.", 404)
    return ok(None, "Reserva eliminada")


if __name__ == "__main__":
    app.run(host="0.0.0.0", port=int(os.environ.get("PORT", 5000)), debug=False)