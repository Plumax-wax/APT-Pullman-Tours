# backend/app.py
import re
import uuid
from datetime import datetime, date

from flask import Flask, request, jsonify
from flask_cors import CORS
from database import get_db_connection, init_db

try:
    from zoneinfo import ZoneInfo
    TZ_MX = ZoneInfo("America/Mexico_City")
except Exception:  # sin tzdata en el servidor
    TZ_MX = None

app = Flask(__name__)

CORS(app, resources={
    r"/api/*": {
        "origins": "*",
        "methods": ["GET", "POST", "PUT", "DELETE", "OPTIONS"],
        "allow_headers": ["Content-Type", "Authorization"]
    }
})

init_db()


def asegurar_columna_folio():
    """Migración automática: agrega la columna `folio` a `reservas` si no existe,
    rellena las reservas viejas y crea un índice único. Es seguro correrla muchas veces."""
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("ALTER TABLE reservas ADD COLUMN IF NOT EXISTS folio VARCHAR(30);")
        conn.commit()
        with conn.cursor() as cur:
            cur.execute("""
                UPDATE reservas
                SET folio = 'APT-' || to_char(now(), 'YYMMDD') || '-' || upper(substr(md5(random()::text || id::text), 1, 6))
                WHERE folio IS NULL;
            """)
        conn.commit()
        try:
            with conn.cursor() as cur:
                cur.execute("CREATE UNIQUE INDEX IF NOT EXISTS reservas_folio_uidx ON reservas (folio);")
            conn.commit()
        except Exception as e:
            conn.rollback()
            print("Aviso: no se pudo crear el índice único de folio:", e)
    except Exception as e:
        conn.rollback()
        print("Aviso: no se pudo preparar la columna folio:", e)
    finally:
        conn.close()


asegurar_columna_folio()

# ---------------- CATÁLOGOS (fuente única de verdad) ----------------
LETRA = r"A-Za-zÁÉÍÓÚáéíóúÑñÜü"
RE_NOMBRE = re.compile(rf"^[{LETRA}]+(?: [{LETRA}]+)*$")
RE_CORREO = re.compile(r"^[A-Za-z0-9._-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+$")
RE_TELEFONO = re.compile(r"^\d{10}$")
RE_FOLIO = re.compile(r"^APT-\d{6}-[A-F0-9]{6}$")

PRECIOS = {
    "Valle de Bravo": 1500, "Taxco": 850, "Puebla": 700,
    "Acapulco": 2300, "Sierra Tarahumara": 16000, "Machu Picchu": 34000,
}
FACTOR_HAB = {"Sencilla": 1.00, "Doble": 1.15, "Suite": 1.35}
EXTRAS = {"alimentos": 450, "hospedaje": 800, "tours": 350}
CUPON_VALIDO = "APT-VIP-10"
MAX_PAX = 50


def texto(valor):
    return str(valor if valor is not None else "").strip()


def hoy_mx():
    """Fecha de hoy en hora de México (evita rechazar 'hoy' cuando el servidor está en UTC)."""
    return datetime.now(TZ_MX).date() if TZ_MX else date.today()


def error(mensaje, codigo=400):
    return jsonify({"estatus": "error", "mensaje": mensaje}), codigo


def validar_cliente(datos):
    nombre = " ".join(texto(datos.get("nombre")).split())
    correo = texto(datos.get("correo")).lower()
    try:
        edad = int(datos.get("edad"))
    except (TypeError, ValueError):
        return "Edad inválida.", None
    if not (2 <= len(nombre) <= 100) or not RE_NOMBRE.match(nombre):
        return "El nombre solo debe contener letras y espacios (mínimo 2).", None
    if len(correo) > 100 or not RE_CORREO.match(correo):
        return "El correo es inválido (un solo @, sin símbolos raros).", None
    if not (18 <= edad <= 120):
        return "La edad debe estar entre 18 y 120.", None
    return None, {"nombre": nombre, "correo": correo, "edad": edad}


def validar_fecha(valor, original=None):
    """Formato AAAA-MM-DD y no pasada. Se permite conservar la fecha original al editar."""
    try:
        f = date.fromisoformat(valor)
    except ValueError:
        raise ValueError("Fecha inválida (usa AAAA-MM-DD).")
    if f < hoy_mx() and valor != original:
        raise ValueError("La fecha del viaje no puede ser en el pasado.")
    return f.isoformat()


def validar_telefono(valor):
    if valor in (None, ""):
        return
    if not RE_TELEFONO.match(texto(valor)):
        raise ValueError("El teléfono debe tener 10 dígitos numéricos.")


def validar_acompanantes(lista, pasajeros):
    if lista in (None, []):
        return
    if not isinstance(lista, list):
        raise ValueError("Acompañantes inválidos.")
    if len(lista) > pasajeros - 1:
        raise ValueError(f"Con {pasajeros} pasajero(s) solo puedes tener {pasajeros - 1} acompañante(s).")
    for a in lista:
        if not isinstance(a, dict):
            raise ValueError("Acompañantes inválidos.")
        nombre = " ".join(texto(a.get("nombre")).split())
        try:
            edad = int(a.get("edad"))
        except (TypeError, ValueError):
            raise ValueError("Revisa los acompañantes: nombre y edad (1-120).")
        if len(nombre) < 2 or not RE_NOMBRE.match(nombre) or not (1 <= edad <= 120):
            raise ValueError("Revisa los acompañantes: nombre y edad (1-120).")


def calcular_total(destino, pasajeros, habitacion="Sencilla", extras=None, cupon=""):
    """Recalcula el total en el servidor. El front NO decide el precio.
    Misma fórmula que el frontend: (base * factor_hab + extras) - 10% si el cupón es válido."""
    if destino not in PRECIOS:
        raise ValueError("Destino inválido.")
    try:
        pax = int(pasajeros)
    except (TypeError, ValueError):
        raise ValueError("Pasajeros inválidos.")
    if not (1 <= pax <= MAX_PAX):
        raise ValueError("Pasajeros entre 1 y 50.")
    if habitacion not in FACTOR_HAB:
        raise ValueError("Habitación inválida.")
    extras = extras if isinstance(extras, dict) else {}
    extras_total = sum(costo for clave, costo in EXTRAS.items() if extras.get(clave) is True)
    subtotal = PRECIOS[destino] * pax * FACTOR_HAB[habitacion] + extras_total
    descuento = round(subtotal * 0.10, 2) if texto(cupon).upper() == CUPON_VALIDO else 0
    return round(subtotal - descuento, 2)


def nuevo_folio():
    return f"APT-{datetime.now().strftime('%y%m%d')}-{uuid.uuid4().hex[:6].upper()}"


# ---------------- RUTAS ----------------

@app.route("/api/guardar_reserva_completa", methods=["POST"])
def guardar_reserva_completa():
    """Crea (o reusa) el cliente y crea la reserva. Recalcula el total en servidor."""
    datos = request.get_json(silent=True) or {}
    err, cli = validar_cliente(datos)
    if err:
        return error(err)

    destino = texto(datos.get("destino"))
    habitacion = texto(datos.get("habitacion")) or "Sencilla"
    try:
        pasajeros = int(datos.get("pasajeros", 1))
    except (TypeError, ValueError):
        return error("Pasajeros inválidos.")

    try:
        fecha = validar_fecha(texto(datos.get("fecha")))
        validar_telefono(datos.get("telefono"))
        total = calcular_total(destino, pasajeros, habitacion, datos.get("extras"), datos.get("cupon"))
        validar_acompanantes(datos.get("acompanantes"), pasajeros)
    except ValueError as e:
        return error(str(e))

    folio = nuevo_folio()

    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            # Reusar cliente por correo
            cur.execute("SELECT id FROM clientes WHERE correo = %s LIMIT 1;", (cli["correo"],))
            row = cur.fetchone()
            if row:
                id_cliente = row["id"]
                cur.execute(
                    "UPDATE clientes SET nombre=%s, edad=%s WHERE id=%s;",
                    (cli["nombre"], cli["edad"], id_cliente),
                )
            else:
                cur.execute(
                    "INSERT INTO clientes (nombre, correo, edad) VALUES (%s, %s, %s) RETURNING id;",
                    (cli["nombre"], cli["correo"], cli["edad"]),
                )
                id_cliente = cur.fetchone()["id"]

            cur.execute(
                """INSERT INTO reservas
                   (id_cliente, destino, fecha_viaje, num_pasajeros, total_pagado, folio)
                   VALUES (%s, %s, %s, %s, %s, %s)
                   RETURNING id;""",
                (id_cliente, destino, fecha, pasajeros, total, folio),
            )
            id_reserva = cur.fetchone()["id"]
        conn.commit()
        return jsonify({
            "estatus": "exito",
            "mensaje": "Reserva guardada.",
            "datos": {"id_cliente": id_cliente, "id_reserva": id_reserva, "total": total, "folio": folio},
        }), 200
    except Exception as e:
        conn.rollback()
        return error(f"Error en BD: {e}", 500)
    finally:
        conn.close()


@app.route("/api/clientes", methods=["GET"])
def listar_clientes():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT c.id, c.nombre, c.correo, c.edad,
                       r.id AS id_reserva, r.destino, r.fecha_viaje,
                       r.num_pasajeros, r.total_pagado
                FROM clientes c
                LEFT JOIN reservas r ON r.id_cliente = c.id
                ORDER BY c.id DESC, r.id DESC;
            """)
            filas = cur.fetchall()
        return jsonify({"estatus": "exito", "mensaje": "OK", "datos": filas}), 200
    except Exception as e:
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/clientes", methods=["POST"])
def crear_cliente():
    datos = request.get_json(silent=True) or {}
    err, cli = validar_cliente(datos)
    if err:
        return error(err)
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "INSERT INTO clientes (nombre, correo, edad) VALUES (%s,%s,%s) RETURNING id;",
                (cli["nombre"], cli["correo"], cli["edad"]),
            )
            id_cliente = cur.fetchone()["id"]
        conn.commit()
        return jsonify({"estatus": "exito", "mensaje": "Cliente creado.", "datos": {"id": id_cliente}}), 201
    except Exception as e:
        conn.rollback()
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/clientes/<int:id>", methods=["PUT"])
def actualizar_cliente(id):
    datos = request.get_json(silent=True) or {}
    err, cli = validar_cliente(datos)
    if err:
        return error(err)
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                "UPDATE clientes SET nombre=%s, correo=%s, edad=%s WHERE id=%s;",
                (cli["nombre"], cli["correo"], cli["edad"], id),
            )
            if cur.rowcount == 0:
                conn.rollback()
                return error("Cliente no encontrado.", 404)
        conn.commit()
        return jsonify({"estatus": "exito", "mensaje": "Cliente actualizado."}), 200
    except Exception as e:
        conn.rollback()
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/clientes/<int:id>", methods=["DELETE"])
def eliminar_cliente(id):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM reservas WHERE id_cliente=%s;", (id,))
            cur.execute("DELETE FROM clientes WHERE id=%s;", (id,))
        conn.commit()
        return jsonify({"estatus": "exito", "mensaje": "Cliente eliminado."}), 200
    except Exception as e:
        conn.rollback()
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/reservas", methods=["GET"])
def listar_reservas():
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT r.id, c.nombre AS nombre_cliente, r.destino, r.fecha_viaje,
                       r.num_pasajeros, r.total_pagado, r.folio
                FROM reservas r
                JOIN clientes c ON c.id = r.id_cliente
                ORDER BY r.id DESC;
            """)
            filas = cur.fetchall()
        return jsonify({"estatus": "exito", "mensaje": "OK", "datos": filas}), 200
    except Exception as e:
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/reservas", methods=["POST"])
def crear_reserva():
    datos = request.get_json(silent=True) or {}
    try:
        id_cliente = int(datos["id_cliente"])
        destino = texto(datos.get("destino"))
        pasajeros = int(datos.get("num_pasajeros", 1))
        fecha = validar_fecha(texto(datos.get("fecha_viaje")))
        # Recalculamos SIEMPRE en el servidor
        total = calcular_total(destino, pasajeros, "Sencilla", None, datos.get("cupon"))
    except (KeyError, TypeError, ValueError) as e:
        return error(f"Datos inválidos: {e}")

    folio = nuevo_folio()
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute(
                """INSERT INTO reservas
                   (id_cliente, destino, fecha_viaje, num_pasajeros, total_pagado, folio)
                   VALUES (%s,%s,%s,%s,%s,%s) RETURNING id;""",
                (id_cliente, destino, fecha, pasajeros, total, folio),
            )
            id_reserva = cur.fetchone()["id"]
        conn.commit()
        return jsonify({"estatus": "exito", "mensaje": "Reserva creada.",
                        "datos": {"id": id_reserva, "total": total, "folio": folio}}), 201
    except Exception as e:
        conn.rollback()
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/reservas/<int:id>", methods=["PUT"])
def actualizar_reserva(id):
    datos = request.get_json(silent=True) or {}
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("SELECT fecha_viaje FROM reservas WHERE id=%s;", (id,))
            actual = cur.fetchone()
            if not actual:
                return error("Reserva no encontrada.", 404)
            fecha_original = str(actual["fecha_viaje"])[:10] if actual["fecha_viaje"] else None

            try:
                destino = texto(datos.get("destino"))
                pasajeros = int(datos.get("num_pasajeros", 1))
                # Se permite conservar la fecha original (aunque ya haya pasado)
                fecha = validar_fecha(texto(datos.get("fecha_viaje")), original=fecha_original)
                total = calcular_total(destino, pasajeros, "Sencilla", None, datos.get("cupon"))
            except (TypeError, ValueError) as e:
                return error(str(e))

            cur.execute(
                """UPDATE reservas
                   SET destino=%s, fecha_viaje=%s, num_pasajeros=%s, total_pagado=%s
                   WHERE id=%s;""",
                (destino, fecha, pasajeros, total, id),
            )
        conn.commit()
        return jsonify({"estatus": "exito", "mensaje": "Reserva actualizada."}), 200
    except Exception as e:
        conn.rollback()
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/reservas/<int:id>", methods=["DELETE"])
def eliminar_reserva(id):
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("DELETE FROM reservas WHERE id=%s;", (id,))
        conn.commit()
        return jsonify({"estatus": "exito", "mensaje": "Reserva eliminada."}), 200
    except Exception as e:
        conn.rollback()
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/validar_folio/<folio>", methods=["GET"])
def validar_folio(folio):
    """Verifica que un folio (el del código de barras) exista y devuelve los datos del viaje."""
    folio = texto(folio).upper()
    if not RE_FOLIO.match(folio):
        return error("Formato de folio inválido.", 400)
    conn = get_db_connection()
    try:
        with conn.cursor() as cur:
            cur.execute("""
                SELECT r.folio, r.destino, r.fecha_viaje, r.num_pasajeros, r.total_pagado,
                       c.nombre AS nombre_cliente
                FROM reservas r
                JOIN clientes c ON c.id = r.id_cliente
                WHERE r.folio = %s
                LIMIT 1;
            """, (folio,))
            row = cur.fetchone()
        if not row:
            return error("Folio no encontrado.", 404)
        return jsonify({"estatus": "exito", "mensaje": "Folio válido.", "datos": {
            "folio": row["folio"],
            "nombre_cliente": row["nombre_cliente"],
            "destino": row["destino"],
            "fecha_viaje": str(row["fecha_viaje"])[:10],
            "num_pasajeros": row["num_pasajeros"],
            "total_pagado": float(row["total_pagado"]),
        }}), 200
    except Exception as e:
        return error(str(e), 500)
    finally:
        conn.close()


@app.route("/api/version", methods=["GET"])
def version():
    """Diagnóstico: si esta ruta responde en Render, el código nuevo ya está desplegado."""
    return jsonify({"version": "folio-v2", "validar_folio": True}), 200


if __name__ == "__main__":
    app.run(debug=True, port=5000)