"""Prepara los datos de Balanza a partir de los datos abiertos del INEGI. Solo usa la biblioteca estándar.

    python scripts/datos.py <carpeta con los zip>     # los que falten se bajan

Fuente: INEGI, Balanza Comercial de Mercancías de México. Aquí solo se suman, se reordenan y se pasan a
miles de dólares; no se estima ni se rellena nada. Lo confidencial se queda sin valor y se cuenta aparte.
"""
import collections
import csv
import io
import json
import pathlib
import re
import sys
import urllib.request
import zipfile

URL = "https://www.inegi.org.mx/contenidos/programas/comext/datosabiertos/conjunto_de_datos_bcmm_{}_csv.zip"
SALIDA = pathlib.Path(__file__).parent.parent / "public" / "datos"
LADO = {"Exportaciones": "x", "Exportación": "x", "Importaciones": "m", "Importación": "m"}
MODOS = {"01": "Marítimo", "04": "Aéreo", "06": "Ferroviario", "07": "Carretero", "09": "Otros"}
ANIO_1 = 2015  # el primero con detalle por país y mes
PARTIDAS = 15


def traer(carpeta: pathlib.Path, nombre: str) -> zipfile.ZipFile:
    ruta = carpeta / f"{nombre}.zip"
    if not ruta.exists():
        print("Bajando", nombre)
        urllib.request.urlretrieve(URL.format(nombre), ruta)
    return zipfile.ZipFile(ruta)


def filas(z: zipfile.ZipFile, patron: str):
    for n in z.namelist():
        if n.startswith("conjunto_de_datos/") and re.search(patron, n):
            with z.open(n) as f:
                yield from csv.DictReader(io.TextIOWrapper(f, "utf-8-sig"))


def catalogo(z: zipfile.ZipFile, nombre: str) -> dict[str, str]:
    with z.open(f"catalogos/{nombre}.csv") as f:
        return {r[0].strip(): r[1].strip() for r in csv.reader(io.TextIOWrapper(f, "utf-8-sig")) if len(r) > 1}


class Serie:
    """Una suma por mes. Un mes sin ningún dato publicado queda en null; si falta una parte, se anota."""

    def __init__(self, n: int):
        self.v: list[float | None] = [None] * n
        self.falta: set[int] = set()

    def suma(self, i: int, valor: str, factor: float = 1):
        if valor == "":
            self.falta.add(i)
        else:
            self.v[i] = (self.v[i] or 0) + float(valor) * factor

    def lista(self) -> list[int | None]:
        # Sin fila en la fuente no hubo operaciones: es cero. Con fila confidencial y nada más, no se sabe.
        return [round(v) if v is not None else (None if i in self.falta else 0) for i, v in enumerate(self.v)]


def ajustar(nombre: str) -> str:
    return re.sub(r"\s+", " ", nombre).strip(" .;:-")


def guardar(ruta: str, dato) -> None:
    p = SALIDA / ruta
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(dato, ensure_ascii=False, separators=(",", ":")), encoding="utf-8", newline="\n")


def revisar(que: str, suma: float, oficial: float, tolerancia: float) -> None:
    dif = abs(suma - oficial) / oficial
    if dif > tolerancia:
        raise SystemExit(f"{que}: la suma ({suma:,.0f}) se aparta {dif:.2%} del total oficial ({oficial:,.0f}).")


def main(carpeta: pathlib.Path) -> None:
    mensual, modo, pais, anual = (traer(carpeta, n) for n in ("mensual", "mensual_mtra", "mensual_paises_bien", "anual"))

    # Totales: de aquí salen el periodo y la vara para revisar todo lo demás.
    oficial: dict[tuple[str, int, int], float] = {}
    estatus: dict[int, str] = {}
    for r in filas(mensual, "."):
        if r["CONCEPTO"].strip() in ("Exportaciones Totales", "Importaciones Totales"):
            oficial[LADO[r["TIPO"]], int(r["ANIO"]), int(r["MES"])] = float(r["VAL_USD"]) * 1000
        estatus[int(r["ANIO"])] = r["ESTATUS"].strip(" .").removeprefix("Cifras ").lower()
    meses = sorted({(a, m) for _, a, m in oficial})
    a0 = meses[0][0]
    n = len(meses)
    idx = {k: i for i, k in enumerate(meses)}
    assert meses == [(a0 + i // 12, i % 12 + 1) for i in range(n)], "faltan meses"
    total = {s: [round(oficial[s, a, m]) for a, m in meses] for s in "xm"}

    # Capítulos y aduanas por modo de transporte (millones en la fuente).
    def por_modo(patron: str, es_detalle):
        serie = collections.defaultdict(lambda: {"x": Serie(n), "m": Serie(n)})
        modos = collections.defaultdict(lambda: {"x": collections.Counter(), "m": collections.Counter()})
        for r in filas(modo, patron):
            c, t = r["CONCEPTO"].strip(), r["MTRA"].strip()
            if not t or not es_detalle(c):
                continue
            i, s = idx[int(r["ANIO"]), int(r["MES"])], LADO[r["TIPO"]]
            serie[c][s].suma(i, r["VAL_USD"], 1000)
            if i >= n - 12 and r["VAL_USD"]:
                modos[c][s][t] += float(r["VAL_USD"]) * 1000
        return serie, modos

    totales_modo = {"Marítimo", "Aéreo", "Ferroviario", "Carretero", "Otros modos"}
    cap, cap_modo = por_modo("capitulo", lambda c: c not in totales_modo)
    adu, adu_modo = por_modo("aduana", lambda c: c not in totales_modo)
    for que, conjunto in (("Capítulos", cap), ("Aduanas", adu)):
        for s in "xm":
            for i in range(n):
                revisar(f"{que} {s} {meses[i]}", sum(e[s].v[i] or 0 for e in conjunto.values()), total[s][i], 0.005)

    # Países (miles en la fuente), sumando los tres tipos de bien.
    nombres = catalogo(anual, "tc_codigo_pais") | catalogo(pais, "tc_pais")
    p0 = idx[ANIO_1, 1]
    paises = collections.defaultdict(lambda: {"x": Serie(n - p0), "m": Serie(n - p0)})
    for r in filas(pais, "."):
        k = r["PAIS_O_D"].strip()
        if k:
            paises[k][LADO[r["TIPO"]]].suma(idx[int(r["ANIO"]), int(r["MES"])] - p0, r["VAL_USD"])
    for s in "xm":
        for i in range(n - p0):
            revisar(f"Países {s} {meses[i + p0]}", sum(e[s].v[i] or 0 for e in paises.values()), total[s][i + p0], 0.01)

    def ficha(id_: str, nombre: str, e: dict, modos: dict | None = None) -> dict:
        f = {"id": id_, "n": nombre, "x": e["x"].lista(), "m": e["m"].lista()}
        falta = {s: sorted(e[s].falta) for s in "xm" if e[s].falta}
        if falta:
            f["falta"] = falta
        if modos:
            f["modos"] = {s: {k: round(v) for k, v in sorted(modos[s].items())} for s in "xm"}
        return f

    def clave_cap(c: str) -> tuple[str, str]:
        m = re.match(r"Capítulo (\d\d) (.+)", c)
        return (m[1], ajustar(m[2])) if m else ("99", "Productos no clasificados")

    fichas_cap = sorted((ficha(*clave_cap(c), e, cap_modo[c]) for c, e in cap.items()), key=lambda f: f["id"])
    nombre_adu = {"Aeropuerto Internacional de la Cd. de México, D.F.": "Aeropuerto de la Ciudad de México", "Otras aduanas": "Otras aduanas",
                  "Lazaro Cardenas, Mich.": "Lázaro Cárdenas, Mich.", "Matamoros,Tamps.": "Matamoros, Tamps."}
    id_adu = lambda c: re.sub(r"[^a-z]+", "-", c.lower().translate(str.maketrans("áéíóúñ", "aeioun"))).strip("-")  # noqa: E731
    fichas_adu = [ficha(id_adu(nombre_adu.get(c, c)), nombre_adu.get(c, c), e, adu_modo[c]) for c, e in sorted(adu.items())]
    nombres["ZZZ"] = "País no identificado"
    fichas_pais = [ficha(k, nombres[k], e) for k, e in sorted(paises.items())]

    # Qué se comercia con quién: capítulo y partida por país y año (dólares en la fuente).
    anios = sorted({int(m[1]) for x in anual.namelist() if (m := re.search(r"cifra_(\d{4})\.csv", x)) and int(m[1]) >= ANIO_1})
    ultimo_anual = anios[-1]
    con_nombre = {f["id"] for f in fichas_cap}
    cruce = collections.defaultdict(lambda: Serie(len(anios)))
    total_cap = collections.defaultdict(float)
    partidas = collections.defaultdict(lambda: Serie(2))
    for j, a in enumerate(anios):
        for r in filas(anual, f"cifra_{a}"):
            t, k = r["TARIFA"].strip(), r["PAIS_O_D"].strip()
            s = LADO[r["TIPO"]]
            if len(t) == 2:
                # El mensual junta en «no clasificados» lo que el anual reparte en los capítulos 98 y 99.
                t = t if t in con_nombre else "99"
                if k:
                    cruce[s, t, k].suma(j, r["VAL_USD"], 0.001)
                elif r["VAL_USD"]:
                    total_cap[s, a] += float(r["VAL_USD"]) / 1000
            elif len(t) == 4 and a >= anios[-1] - 1:
                partidas[s, t, k].suma(a - anios[-1] + 1, r["VAL_USD"], 0.001)
        for s in "xm":
            revisar(f"Anual {s} {a}", total_cap[s, a], sum(oficial[s, a, m] for m in range(1, 13)), 0.005)
        print("Año", a, "listo")

    with anual.open("catalogos/tc_tigie.csv") as f:
        nombre_partida = {}
        for r in csv.DictReader(io.TextIOWrapper(f, "utf-8-sig")):
            if len(r["TARIFA"]) == 4 and r["VERSION"][:4] <= str(ultimo_anual):
                nombre_partida[r["TARIFA"]] = ajustar(r["DESCRIPCION"])  # queda la versión más reciente

    por_pais, por_cap = collections.defaultdict(dict), collections.defaultdict(dict)
    for (s, t, k), e in cruce.items():
        v = e.lista()
        if any(v) or None in v:
            por_pais[k].setdefault(s, {})[t] = v
            por_cap[t].setdefault(s, {})[k] = v
    part_pais, part_cap = collections.defaultdict(list), collections.defaultdict(list)
    for clave in partidas:
        c = clave[1][:2]
        (part_pais[clave[2]] if clave[2] else part_cap[c if c in con_nombre else "99"]).append(clave)

    def top(claves):
        r = {"x": [], "m": []}
        for s, t, k in claves:
            v = partidas[s, t, k].lista()
            if v[1]:
                r[s].append([t, nombre_partida[t], v[1], v[0]])
        return {s: sorted(xs, key=lambda x: -x[2])[:PARTIDAS] for s, xs in r.items()}

    conocidos = {f["id"] for f in fichas_pais}
    # El INEGI publica la exportación anual de petróleo por continente, no por país.
    sobran = {k: f"{nombres[k]}, sin detalle por país" for k in sorted(por_pais) if k not in conocidos}
    print("Solo en el anual:", sobran)
    for k in conocidos:
        guardar(f"pais/{k}.json", {"x": {}, "m": {}, **por_pais.get(k, {}), "partidas": top(part_pais.get(k, []))})
    for f in fichas_cap:
        guardar(f"capitulo/{f['id']}.json", {"x": {}, "m": {}, **por_cap.get(f["id"], {}), "partidas": top(part_cap.get(f["id"], []))})
    guardar("base.json", {
        "inicio": a0, "meses": n, "inicioPais": p0, "anios": anios, "estatus": {str(a): e for a, e in estatus.items()},
        "modos": MODOS, "otros": sobran, "total": total, "paises": fichas_pais, "capitulos": fichas_cap, "aduanas": fichas_adu,
    })
    print(f"{n} meses hasta {meses[-1]}, {len(fichas_pais)} países, {len(fichas_cap)} capítulos, {len(fichas_adu)} aduanas.")


if __name__ == "__main__":
    main(pathlib.Path(sys.argv[1]))
