"""Datos de ejemplo para que la aplicación tenga información desde el primer arranque.

Todas las cuentas de ejemplo usan la contraseña:  contrasena1
Para reiniciar la base de datos: borra backend/selloya.db y vuelve a iniciar el servidor
(o ejecuta:  python -m app.seed  desde la carpeta backend/).
"""
import random
from datetime import date, datetime, time, timedelta

from sqlalchemy.orm import Session

from .models import (Incidencia, MensajeIncidencia, Negocio, Notificacion, Plan, Promocion, Recompensa, Sello,
                     Tarjeta, Usuario)
from .seguridad import cifrar_clave

CLAVE = "contrasena1"


def img(foto: str, ancho: int = 900) -> str:
    return f"https://images.unsplash.com/photo-{foto}?w={ancho}&q=70&auto=format&fit=crop"


NOMBRES = ["Camila Torres", "Santiago Herrera", "Valeria Castro", "Mateo Ramírez", "Isabella Moreno", "Samuel Díaz",
           "Mariana López", "Nicolás Vargas", "Gabriela Rojas", "Sebastián Ortiz", "Daniela Jiménez", "Tomás Romero",
           "Sara Navarro", "Juan Pablo Ruiz", "Luciana Medina", "Emiliano Suárez", "Antonella Cruz", "David Ríos",
           "Paula Mendoza", "Felipe Guerrero", "Natalia Peña", "Alejandro Silva", "Juliana Cárdenas", "Martín Cortés",
           "Manuela Pardo", "Esteban Molina", "Catalina Reyes", "Andrés Felipe Gil", "Laura Sofía Arias", "Diego Patiño",
           "María José Rincón", "Simón Becerra", "Ana Lucía Prieto", "Julián Castaño", "Carolina Mejía", "Kevin Salazar"]


def cargar_datos_iniciales(bd: Session) -> None:
    rnd = random.Random(2026)
    ahora = datetime.now().replace(second=0, microsecond=0)
    hoy = ahora.date()
    clave = cifrar_clave(CLAVE)

    # ---------- Planes ----------
    gratuito = Plan(nombre="Gratuito", precio=0, max_clientes=50, max_promociones=1, etiqueta="Para empezar",
                    descripcion="Hasta 50 clientes · 1 código QR · 1 promoción activa")
    plan_negocio = Plan(nombre="Negocio", precio=29000, max_clientes=None, max_promociones=None, permite_destacar=True,
                        etiqueta="Más elegido",
                        descripcion="Clientes ilimitados · Promociones ilimitadas · Promoción destacada en el carrusel")
    pro = Plan(nombre="Pro", precio=59000, max_clientes=None, max_promociones=None, permite_destacar=True,
               etiqueta="Para crecer",
               descripcion="Todo lo del plan Negocio · Estadísticas premium · Recompensas patrocinadas")
    bd.add_all([gratuito, plan_negocio, pro])
    bd.flush()

    def usuario(nombre, correo, rol, **extra):
        u = Usuario(nombre=nombre, correo=correo, clave_hash=clave, rol=rol, **extra)
        bd.add(u)
        return u

    # ---------- Usuarios principales ----------
    usuario("Valentina Ruiz", "v.ruiz@selloya.co", "admin", creado=ahora - timedelta(days=200))
    laura = usuario("Laura Gómez", "laura.gomez@correo.com", "cliente", nacimiento=date(1998, 5, 12),
                    avatar_url=img("1438761681033-6461ffad8d80", 160), creado=ahora - timedelta(days=90))
    andres = usuario("Andrés Pérez", "andres.perez@correo.com", "cliente",
                     avatar_url=img("1507003211169-0a1dd7228f2d", 160), creado=ahora - timedelta(days=60))
    marta = usuario("Marta Rodríguez", "marta.rodriguez@correo.com", "cliente",
                    avatar_url=img("1494790108377-be9c29b29330", 160), creado=ahora - timedelta(days=80))
    otros = [usuario(n, f"{n.lower().replace(' ', '.').translate(str.maketrans('áéíóú', 'aeiou'))}@correo.com", "cliente")
             for n in NOMBRES]
    bd.flush()

    def negocio(dueno, correo, **datos):
        u = usuario(dueno, correo, "negocio", creado=datos.get("creado", ahora - timedelta(days=120)))
        bd.flush()
        n = Negocio(propietario_id=u.id, **datos)
        bd.add(n)
        bd.flush()
        return n

    cafe = negocio("Andrea Ríos", "hola@cafelaesquina.co", nombre="Café La Esquina", categoria="Cafetería",
                   direccion="Cra. 7 # 45-10, Bogotá", telefono="+57 601 555 0110",
                   horario="Lun. a sáb. · 7:00 a. m. – 7:00 p. m.", imagen_url=img("1554118811-1e0d58224f24", 1200),
                   imagen_alt="Interior de una cafetería con mesas y plantas", codigo="CAFE-4821", estado="activo",
                   plan_id=gratuito.id, plan_desde=hoy - timedelta(days=53), meta_sellos=10,
                   recompensa="Café americano gratis", vigencia_dias=30, sellos_por_dia=1, sello_bienvenida=True,
                   codigo_actualizado=ahora - timedelta(days=53), creado=ahora - timedelta(days=150))
    trigal = negocio("Hernán Patiño", "hola@eltrigal.co", nombre="Panadería El Trigal", categoria="Panadería",
                     direccion="Cra. 11 # 93-24, Bogotá", telefono="+57 310 555 0142",
                     horario="Todos los días · 6:00 a. m. – 8:00 p. m.", imagen_url=img("1509440159596-0249088772ff", 1200),
                     imagen_alt="Panes artesanales con espigas de trigo", codigo="PANT-1180", estado="activo",
                     plan_id=plan_negocio.id, plan_desde=hoy - timedelta(days=26), meta_sellos=8,
                     recompensa="Croissant gratis", vigencia_dias=30, sellos_por_dia=1,
                     creado=ahora - timedelta(days=110))
    estilo = negocio("Sofía Méndez", "hola@peluqueriaestilo.co", nombre="Peluquería Estilo", categoria="Peluquería",
                     direccion="Cl. 53 # 13-40, Bogotá", telefono="+57 315 555 0190",
                     horario="Mar. a sáb. · 9:00 a. m. – 7:00 p. m.", imagen_url=img("1585747860715-2ba37e788b70", 1200),
                     imagen_alt="Sillas de una peluquería con espejos", codigo="PELU-0602", estado="activo",
                     plan_id=gratuito.id, plan_desde=hoy - timedelta(days=90), meta_sellos=6,
                     recompensa="Corte de cabello gratis", vigencia_dias=60, sellos_por_dia=1,
                     creado=ahora - timedelta(days=100))
    rosa = negocio("Rosa Castillo", "rosa@donarosa.co", nombre="Restaurante Doña Rosa", categoria="Restaurante",
                   direccion="Cl. 45 # 20-15, Bogotá", telefono="+57 320 555 0177",
                   horario="Lun. a dom. · 11:30 a. m. – 4:00 p. m.", imagen_url=img("1559925393-8be0ec4767c8", 1200),
                   imagen_alt="Restaurante con mesas en la calle", codigo="DONA-3391", estado="suspendido",
                   plan_id=pro.id, plan_desde=hoy - timedelta(days=115), meta_sellos=10, recompensa="Postre gratis",
                   creado=ahora - timedelta(days=130))
    negocio("Julián Torres", "hola@laespiga.co", nombre="Panadería La Espiga", categoria="Panadería",
            direccion="Cl. 72 # 9-30, Bogotá", telefono="+57 311 555 0123", imagen_url=img("1608198093002-ad4e005484ec", 1200),
            imagen_alt="Variedad de panes artesanales en una canasta", codigo="ESPI-2207", estado="pendiente",
            plan_id=gratuito.id, plan_solicitado_id=plan_negocio.id, recompensa="Pan de bono gratis",
            meta_sellos=8, creado=ahora - timedelta(hours=3))
    negocio("Camila Vargas", "hola@barberiadonjulio.co", nombre="Barbería Don Julio", categoria="Peluquería",
            direccion="Cra. 15 # 85-12, Bogotá", telefono="+57 312 555 0155", codigo="BARB-5530", estado="pendiente",
            plan_id=gratuito.id, recompensa="Corte gratis", meta_sellos=6,
            creado=ahora - timedelta(days=1, hours=2))

    # ---------- Historial de sellos ----------
    horas_por_categoria = {"Cafetería": [7, 7, 8, 8, 8, 9, 9, 10, 12, 15, 17],
                           "Panadería": [6, 7, 7, 8, 9, 12, 16, 17, 18, 18],
                           "Peluquería": [9, 10, 11, 14, 15, 16, 17, 18],
                           "Restaurante": [12, 12, 13, 13, 14]}

    def momento(dia: date, n: Negocio) -> datetime:
        hora = rnd.choice(horas_por_categoria[n.categoria])
        return datetime.combine(dia, time(hora, rnd.randint(0, 59)))

    def simular(cliente: Usuario, n: Negocio, ciclos: int, finales: int, dias_inicio: int,
                ultimo: datetime | None = None, pendiente: str | None = None) -> Tarjeta:
        """Crea una tarjeta con «ciclos» recompensas ya canjeadas y «finales» sellos en el ciclo actual."""
        total = ciclos * n.meta_sellos + finales
        fin = ultimo or momento(hoy - timedelta(days=rnd.randint(0, 12)), n)
        inicio_dia = hoy - timedelta(days=dias_inicio)
        dias_disponibles = max((fin.date() - inicio_dia).days, 1)
        if total > dias_disponibles:  # máximo un sello por día
            inicio_dia = fin.date() - timedelta(days=total + 3)
            dias_disponibles = total + 3
        dias = sorted(rnd.sample(range(dias_disponibles), max(total - 1, 0)))
        fechas = [momento(inicio_dia + timedelta(days=d), n) for d in dias] + ([fin] if total else [])
        tarjeta = Tarjeta(cliente_id=cliente.id, negocio_id=n.id, sellos=0,
                          creada=(fechas[0] if fechas else ahora) - timedelta(minutes=1))
        bd.add(tarjeta)
        bd.flush()
        if cliente.creado > tarjeta.creada:
            cliente.creado = tarjeta.creada
        sellos = 0
        for i, f in enumerate(fechas):
            sellos += 1
            bd.add(Sello(tarjeta_id=tarjeta.id, fecha=f, numero=sellos, meta=n.meta_sellos))
            completo = sellos == n.meta_sellos
            es_ultimo = i == len(fechas) - 1
            if completo and not (es_ultimo and pendiente):
                vence = f.date() + timedelta(days=n.vigencia_dias)
                if vence < hoy and rnd.random() < 0.15:  # algunas recompensas se vencieron sin canjear
                    bd.add(Recompensa(tarjeta_id=tarjeta.id, descripcion=n.recompensa, meta=n.meta_sellos, ganada=f,
                                      vence=vence, estado="vencida"))
                else:
                    entrega = min(f + timedelta(days=rnd.randint(0, 6), hours=rnd.randint(1, 5)), ahora - timedelta(hours=1))
                    bd.add(Recompensa(tarjeta_id=tarjeta.id, descripcion=n.recompensa, meta=n.meta_sellos, ganada=f,
                                      vence=vence, estado="canjeada", codigo_canje=f"CJ-{rnd.randint(1000, 9999)}",
                                      solicitada=entrega - timedelta(minutes=3), entregada=entrega))
                sellos = 0
        tarjeta.sellos = sellos
        if pendiente:
            r = Recompensa(tarjeta_id=tarjeta.id, descripcion=n.recompensa, meta=n.meta_sellos, ganada=fin,
                           vence=fin.date() + timedelta(days=n.vigencia_dias), estado=pendiente)
            if pendiente == "solicitada":
                r.codigo_canje = "CJ-2931"
                r.solicitada = ahora - timedelta(minutes=5)
            bd.add(r)
        return tarjeta

    # Laura (cuenta principal de demostración)
    simular(laura, cafe, 1, 7, 70, ultimo=datetime.combine(hoy - timedelta(days=1), time(8, 40)))
    simular(laura, trigal, 1, 8, 60, ultimo=ahora - timedelta(days=3, hours=2), pendiente="disponible")
    simular(laura, estilo, 1, 2, 80, ultimo=datetime.combine(hoy - timedelta(days=24), time(16, 20)))
    # Marta tiene un canje pendiente de entrega en Café La Esquina
    simular(marta, cafe, 2, 10, 75, ultimo=ahora - timedelta(minutes=40), pendiente="solicitada")
    simular(andres, cafe, 0, 3, 20, ultimo=ahora - timedelta(minutes=25))
    simular(andres, trigal, 1, 4, 50)

    # Resto de clientes
    for i, c in enumerate(otros):
        c.creado = ahora
        if i < 33:
            simular(c, cafe, rnd.choice([0, 0, 1, 1, 2]), rnd.randint(1, 9), rnd.randint(20, 150),
                    ultimo=ahora - timedelta(minutes=rnd.randint(30, 300)) if i < 4 else None)
        if i % 2 == 0:
            simular(c, trigal, rnd.choice([0, 1, 1, 2]), rnd.randint(1, 7), rnd.randint(10, 100))
        if i % 3 == 0:
            simular(c, estilo, rnd.choice([0, 1]), rnd.randint(1, 5), rnd.randint(20, 90))
        if i % 5 == 0:
            simular(c, rosa, 0, rnd.randint(1, 8), rnd.randint(100, 120),
                    ultimo=momento(hoy - timedelta(days=rnd.randint(70, 95)), rosa))
    for c in otros:
        if c.creado == ahora:
            c.creado = ahora - timedelta(days=rnd.randint(1, 40))

    # ---------- Promociones ----------
    def promo(n, titulo, desc, inicio, fin, foto, alt, destacada=False, vistas=0):
        bd.add(Promocion(negocio_id=n.id, titulo=titulo, descripcion=desc, inicio=hoy + timedelta(days=inicio),
                         fin=hoy + timedelta(days=fin), imagen_url=img(foto, 600), imagen_alt=alt,
                         destacada=destacada, vistas=vistas, creada=ahora + timedelta(days=min(inicio, 0) - 1)))

    promo(cafe, "2×1 en capuchinos", "Válido de lunes a viernes de 7:00 a 10:00 a. m. Un 2×1 por cliente.", -5, 20,
          "1495474472287-4d71bcdd2085", "Dos capuchinos con arte latte sobre una mesa", vistas=128)
    promo(cafe, "Combo desayuno −15 %", "Huevos, pan y café americano con 15 % de descuento.", 6, 20,
          "1497935586351-b67a49e012bf", "Desayuno con café sobre una tabla de madera")
    promo(cafe, "Café de origen 250 g −10 %", "Café de Huila recién tostado.", -60, -31,
          "1511920170033-f8396924c348", "Café molido y granos de café", vistas=96)
    promo(trigal, "Lleva 3 panes artesanales y paga 2", "Aplica para pan de masa madre y baguette.", -3, 15,
          "1509440159596-0249088772ff", "Panes artesanales con espigas de trigo", vistas=74)
    promo(trigal, "Croissant + café por $9.000", "Todos los días antes de las 10:00 a. m.", -1, 10,
          "1555507036-ab1f4038808a", "Croissant recién horneado", destacada=True, vistas=51)
    promo(estilo, "Corte + barba −20 %", "De martes a jueves, con cita previa.", -10, 5,
          "1585747860715-2ba37e788b70", "Sillas de una peluquería con espejos", vistas=33)
    promo(rosa, "Almuerzo ejecutivo + postre", "De lunes a viernes.", -100, -70,
          "1559925393-8be0ec4767c8", "Restaurante con mesas en la calle", vistas=40)

    # ---------- Notificaciones de Laura ----------
    for tipo, titulo, detalle, enlace, horas, leida in [
        ("promocion", "Café La Esquina publicó: 2×1 en capuchinos", "Promoción vigente", "promociones.html", 5, False),
        ("promocion", "Panadería El Trigal publicó: Croissant + café por $9.000", "Promoción vigente", "promociones.html", 26, False),
        ("recompensa", "Tu croissant gratis está listo", "Panadería El Trigal", "recompensas.html", 74, True),
        ("sello", "Sumaste un sello en Café La Esquina", "Sello 7 de 10", "historial.html", 30, True),
        ("recompensa", "Tu recompensa vence en 27 días", "Croissant gratis · Panadería El Trigal", "recompensas.html", 72, True),
    ]:
        bd.add(Notificacion(usuario_id=laura.id, tipo=tipo, titulo=titulo, detalle=detalle, enlace=enlace,
                            leida=leida, fecha=ahora - timedelta(hours=horas)))

    # ---------- Incidencias de soporte ----------
    inc1 = Incidencia(negocio_id=rosa.id, reporto="Restaurante Doña Rosa", correo="rosa@donarosa.co",
                      asunto="No puedo descargar mi QR", prioridad="alta", estado="abierta", asignada_a="Valentina Ruiz",
                      creada=ahora - timedelta(hours=2))
    inc2 = Incidencia(negocio_id=cafe.id, reporto="Café La Esquina", correo="hola@cafelaesquina.co",
                      asunto="Cambio de plan", prioridad="media", estado="resuelta", asignada_a="Valentina Ruiz",
                      creada=ahora - timedelta(days=20), resuelta=ahora - timedelta(days=19, hours=20))
    inc3 = Incidencia(usuario_id=laura.id, reporto="Laura G. (cliente)", correo=laura.correo,
                      asunto="No se sumó un sello", prioridad="baja", estado="resuelta", asignada_a="Valentina Ruiz",
                      creada=ahora - timedelta(days=30), resuelta=ahora - timedelta(days=29, hours=18))
    bd.add_all([inc1, inc2, inc3])
    bd.flush()
    bd.add_all([
        MensajeIncidencia(incidencia_id=inc1.id, autor="Rosa (Doña Rosa)", fecha=ahora - timedelta(hours=2),
                          texto="Hola, al tocar «Descargar PDF» no pasa nada. Lo necesito para imprimirlo hoy."),
        MensajeIncidencia(incidencia_id=inc1.id, autor="Nota interna", es_equipo=True, interno=True,
                          fecha=ahora - timedelta(hours=1, minutes=35),
                          texto="La suscripción Pro está suspendida por pago; el botón queda bloqueado."),
        MensajeIncidencia(incidencia_id=inc2.id, autor="Andrea Ríos", fecha=inc2.creada,
                          texto="¿Cómo paso al plan Negocio más adelante?"),
        MensajeIncidencia(incidencia_id=inc2.id, autor="Valentina Ruiz", es_equipo=True,
                          fecha=inc2.creada + timedelta(hours=2, minutes=10),
                          texto="Hola, Andrea. Desde «Plan y suscripción» puedes pedir el cambio y lo activamos en 24 horas."),
        MensajeIncidencia(incidencia_id=inc3.id, autor="Laura Gómez", fecha=inc3.creada,
                          texto="Ayer compré en Café La Esquina y no se sumó el sello."),
        MensajeIncidencia(incidencia_id=inc3.id, autor="Valentina Ruiz", es_equipo=True,
                          fecha=inc3.creada + timedelta(hours=4, minutes=30),
                          texto="Hola, Laura. Revisamos y el código estaba mal escrito. Ya puedes registrar el sello de nuevo."),
    ])
    bd.commit()


if __name__ == "__main__":
    from .database import RUTA_BD, Base, SesionLocal, engine

    if RUTA_BD.exists():
        RUTA_BD.unlink()
    Base.metadata.create_all(engine)
    with SesionLocal() as sesion:
        cargar_datos_iniciales(sesion)
    print(f"Base de datos reiniciada en {RUTA_BD}")
