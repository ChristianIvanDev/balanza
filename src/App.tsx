import { useEffect, useMemo, useState } from 'react';
import { Aviso, abrirDescargo } from './Aviso';
import { Grafica } from './Grafica';
import { acumulada, buscar, cambio, cambioAnual, csv, dinero, doce, doceVisible, incompletos, leerRuta, mayores, mes, ordenar, porciento, ventana } from './calculos';
import type { Base, Detalle, Ficha, Lado, Renglon, Tipo } from './calculos';

const REPO = 'https://github.com/ChristianIvanDev/balanza';
const FUENTE = 'https://www.inegi.org.mx/programas/comext/';
const TIPOS: Record<Tipo, { nombre: string; busca: string; grupo: 'paises' | 'capitulos' | 'aduanas'; inicial: string }> = {
  pais: { nombre: 'País', busca: 'Buscar país', grupo: 'paises', inicial: 'USA' },
  producto: { nombre: 'Producto', busca: 'Buscar producto o capítulo', grupo: 'capitulos', inicial: '87' },
  aduana: { nombre: 'Aduana', busca: 'Buscar aduana', grupo: 'aduanas', inicial: 'nuevo-laredo-tamps' },
};
const LADOS: [Lado, string][] = [['x', 'Exportaciones'], ['m', 'Importaciones']];

async function traer<T>(ruta: string): Promise<T> {
  const r = await fetch(`${import.meta.env.BASE_URL}datos/${ruta}`);
  if (!r.ok) throw new Error(String(r.status));
  return r.json() as Promise<T>;
}

export function App() {
  const [base, setBase] = useState<Base | null>(null);
  const [falla, setFalla] = useState(false);
  const [ruta, setRuta] = useState(() => leerRuta(location.hash));
  const [q, setQ] = useState('');

  useEffect(() => {
    traer<Base>('base.json').then(setBase, () => setFalla(true));
    const f = () => setRuta(leerRuta(location.hash));
    window.addEventListener('hashchange', f);
    return () => window.removeEventListener('hashchange', f);
  }, []);

  const t = TIPOS[ruta.tipo];
  const lista = useMemo(() => (base ? ordenar(base[t.grupo]) : []), [base, t]);
  const vistas = useMemo(() => buscar(lista, q), [lista, q]);
  const ficha = lista.find((f) => f.id === ruta.id) ?? lista.find((f) => f.id === t.inicial) ?? lista[0];
  const maximo = lista.length ? Math.max(...lista.flatMap((f) => [doceVisible(f.x), doceVisible(f.m)])) : 1;

  return (
    <div className="app">
      <header className="cabecera">
        <a className="marca" href="./"><img src="favicon.svg" alt="" width="30" height="30" />Balanza</a>
        <a className="boton" href={REPO} target="_blank" rel="noopener">Código</a>
      </header>
      <main className="contenido">
        <div className="intro">
          <h1>Qué vende México, qué compra y a quién</h1>
          <p>{base ? <Resumen base={base} /> : 'El comercio exterior de México con datos abiertos del INEGI.'}</p>
        </div>
        {falla && <p className="cargando" role="alert">No se pudieron cargar los datos. Revisa tu conexión y vuelve a abrir la página.</p>}
        {!base && !falla && <p className="cargando" role="status">Cargando los datos…</p>}
        {base && ficha && (
          <div className="explorador">
            <nav className="panel lista" aria-label="Elegir qué ver">
              <div className="lista__cabeza">
                <div className="opciones" role="group" aria-label="Ver por">
                  {(Object.keys(TIPOS) as Tipo[]).map((k) => <button key={k} type="button" aria-pressed={k === ruta.tipo} onClick={() => { setQ(''); location.hash = k; }}>{TIPOS[k].nombre}</button>)}
                </div>
                <input type="search" value={q} aria-label={t.busca} placeholder={t.busca} onChange={(e) => setQ(e.target.value)} />
              </div>
              {vistas.length ? (
                <ul key={ruta.tipo}>
                  {vistas.map((f) => (
                    <li key={f.id}>
                      <button type="button" className="fila" aria-current={f === ficha} onClick={() => { location.hash = `${ruta.tipo}/${f.id}`; }}>
                        <span className="fila__nombre">{ruta.tipo === 'producto' && <span className="tenue num">{f.id} </span>}{f.n}</span>
                        <span className="fila__barras" title={`Exportaciones ${dinero(doceVisible(f.x))}, importaciones ${dinero(doceVisible(f.m))}`}>
                          {LADOS.map(([l]) => <span key={l} className={`barra barra--${l}`} style={{ width: `${(doceVisible(f[l]) / maximo) * 100}%` }} />)}
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : <p className="lista__vacio">Nada con ese nombre.</p>}
            </nav>
            <Vista key={`${ruta.tipo}/${ficha.id}`} base={base} tipo={ruta.tipo} f={ficha} />
          </div>
        )}
      </main>
      <Aviso
        clave="balanza:descargo:v1"
        nombre="Balanza"
        fuenteOficial={'el INEGI, en su programa «Balanza Comercial de Mercancías de México»,'}
        especificos={[<><strong>No es un sitio del INEGI ni cuenta con su respaldo.</strong> Las sumas, los cambios porcentuales y las gráficas son de Balanza.</>]}
      />
      <footer className="pie">
        <p>Fuente: INEGI, <a href={FUENTE} target="_blank" rel="noopener">Balanza Comercial de Mercancías de México</a>{base && <>, cifras a {mes(base.inicio, base.meses - 1)}</>}. Balanza suma y reordena esos datos; el INEGI no participa ni respalda este sitio.</p>
        <p>No se guarda nada de lo que consultas. <button type="button" className="enlace-descargo" onClick={abrirDescargo}>Descargo de responsabilidad</button>. <a href={REPO} target="_blank" rel="noopener">Código en GitHub</a></p>
      </footer>
    </div>
  );
}

function Resumen({ base }: { base: Base }) {
  const { x, m } = base.total;
  const saldo = x.at(-1)! - m.at(-1)!;
  return <>En {mes(base.inicio, base.meses - 1)} México exportó {dinero(x.at(-1)!)} de dólares ({porciento(cambio(x.at(-1)!, x.at(-13)!))} en un año) e importó {dinero(m.at(-1)!)} ({porciento(cambio(m.at(-1)!, m.at(-13)!))}): {saldo >= 0 ? 'un superávit' : 'un déficit'} de {dinero(Math.abs(saldo))}.</>;
}

function Vista({ base, tipo, f }: { base: Base; tipo: Tipo; f: Ficha }) {
  const [periodo, setPeriodo] = useState<'mes' | 'doce'>('mes');
  const [tabla, setTabla] = useState(false);
  const desde = tipo === 'pais' ? base.inicioPais : 0;
  const series = useMemo(() => (periodo === 'mes' ? { x: f.x, m: f.m } : { x: acumulada(f.x), m: acumulada(f.m) }), [f, periodo]);
  const [x12, m12] = [doceVisible(f.x), doceVisible(f.m)];
  const saldo = x12 - m12;
  const faltan = Math.max(incompletos(f, 'x'), incompletos(f, 'm'));
  const ultimo = mes(base.inicio, base.meses - 1);

  const frase = x12 + m12 === 0 ? (faltan ? 'El INEGI no publica las cifras de los últimos 12 meses por confidencialidad.' : 'Sin comercio registrado en los últimos 12 meses.') : {
    pais: saldo >= 0 ? `En los últimos 12 meses México le vendió ${dinero(saldo)} de dólares más de lo que le compró.` : `En los últimos 12 meses México le compró ${dinero(-saldo)} de dólares más de lo que le vendió.`,
    producto: saldo >= 0 ? `En los últimos 12 meses México vendió ${dinero(saldo)} de dólares más de lo que compró.` : `En los últimos 12 meses México compró ${dinero(-saldo)} de dólares más de lo que vendió.`,
    aduana: `Por aquí pasó ${porciento((x12 + m12) / (doce(base.total.x)! + doce(base.total.m)!)).replace('+', '')} del valor que México comerció en los últimos 12 meses.`,
  }[tipo];

  const bajar = () => {
    const url = URL.createObjectURL(new Blob(['\ufeff', csv(base.inicio, desde, f.x, f.m)], { type: 'text/csv;charset=utf-8' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `balanza-${tipo}-${f.id}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <article className="panel detalle" aria-labelledby="t-detalle">
      <h2 id="t-detalle">{f.n}</h2>
      <p className="detalle__frase">{frase}</p>
      <dl className="cifras">
        {LADOS.map(([l, n]) => {
          const { valor, parcial } = ventana(f, l), c = cambioAnual(f, l);
          return <div key={l}><dt><span className={`clave clave--${l}`} />{n}</dt><dd><strong>{dinero(parcial && !valor ? null : valor)}</strong><span>{parcial ? 'con partes confidenciales' : c !== null && `${porciento(c)} en un año`}</span></dd></div>;
        })}
        <div><dt>Saldo</dt><dd><strong>{dinero(faltan && !x12 && !m12 ? null : saldo)}</strong><span>dólares, 12 meses a {ultimo}</span></dd></div>
      </dl>
      <div className="controles">
        <div className="opciones" role="group" aria-label="Periodo de la gráfica">
          <button type="button" aria-pressed={periodo === 'mes'} onClick={() => setPeriodo('mes')}>Cada mes</button>
          <button type="button" aria-pressed={periodo === 'doce'} onClick={() => setPeriodo('doce')}>Suma de 12 meses</button>
        </div>
        <div>
          <button type="button" className="boton" onClick={() => setTabla(!tabla)}>{tabla ? 'Ver gráfica' : 'Ver tabla'}</button>
          <button type="button" className="boton" onClick={bajar}>Bajar CSV</button>
        </div>
      </div>
      {tabla ? (
        <div className="tabla" tabIndex={0} role="region" aria-label="Datos de la gráfica">
          <table>
            <thead><tr><th scope="col">Mes</th><th scope="col">Exportaciones</th><th scope="col">Importaciones</th></tr></thead>
            <tbody>{series.x.map((v, i) => ({ v, i })).reverse().filter(({ v, i }) => periodo === 'mes' || i >= 11 || v !== null).map(({ v, i }) => <tr key={i}><th scope="row">{mes(base.inicio, i + desde)}</th><td>{dinero(v)}</td><td>{dinero(series.m[i])}</td></tr>)}</tbody>
          </table>
        </div>
      ) : <Grafica {...series} inicio={base.inicio} desde={desde} titulo={`${f.n}: exportaciones e importaciones, ${periodo === 'mes' ? 'cada mes' : 'suma de 12 meses'}`} />}
      {faltan > 0 && <p className="nota">El INEGI no publica parte de {faltan === 1 ? 'un mes' : `${faltan} de los últimos 12 meses`} por confidencialidad, así que las sumas quedan por debajo de lo real.</p>}
      {tipo !== 'aduana' && <Desglose base={base} tipo={tipo} f={f} />}
      {f.modos && <Modos base={base} f={f} />}
    </article>
  );
}

function Desglose({ base, tipo, f }: { base: Base; tipo: 'pais' | 'producto'; f: Ficha }) {
  const [d, setD] = useState<Detalle | null>(null);
  const [falla, setFalla] = useState(false);
  const [fino, setFino] = useState(false);
  useEffect(() => {
    let vivo = true;
    traer<Detalle>(`${tipo === 'pais' ? 'pais' : 'capitulo'}/${f.id}.json`).then((r) => vivo && setD(r), () => vivo && setFalla(true));
    return () => { vivo = false; };
  }, [tipo, f.id]);

  const anio = base.anios.at(-1)!;
  const nombres = useMemo(() => new Map([...base.capitulos, ...base.paises].map((x) => [x.id, x.n])), [base]);
  const nombre = (k: string) => nombres.get(k) ?? base.otros[k] ?? k;
  const enlace = (k: string) => (nombres.has(k) ? `#${tipo === 'pais' ? 'producto' : 'pais'}/${k}` : undefined);
  const petroleo = tipo === 'pais' ? !f.id.startsWith('Z') : f.id === '27';
  const partidas = !!d && (d.partidas.x.length > 0 || d.partidas.m.length > 0);

  return (
    <section className="desglose" aria-labelledby="t-desglose">
      <div className="desglose__cabeza">
        <h3 id="t-desglose">{tipo === 'pais' ? `Qué se comercia, ${anio}` : fino ? `Qué incluye, ${anio}` : `Con quién, ${anio}`}</h3>
        {partidas && (
          <div className="opciones" role="group" aria-label="Detalle">
            <button type="button" aria-pressed={!fino} onClick={() => setFino(false)}>{tipo === 'pais' ? 'Por capítulo' : 'Por país'}</button>
            <button type="button" aria-pressed={fino} onClick={() => setFino(true)}>Por partida</button>
          </div>
        )}
      </div>
      {falla ? <p className="tenue">No se pudo cargar el detalle.</p> : !d ? <p className="tenue" role="status">Cargando el detalle…</p> : (
        <div className="columnas">
          {LADOS.map(([l, n]) => {
            const todo = mayores(d[l], nombre);
            const filas: Renglon[] = fino ? d.partidas[l].slice(0, 10).map(([id, nom, valor, antes]) => ({ id, nombre: nom, valor, antes })) : todo.filas;
            return <Columna key={l} lado={l} titulo={n} filas={filas} total={todo.total} resto={fino ? 0 : todo.resto} enlace={fino ? undefined : enlace} />;
          })}
        </div>
      )}
      <p className="nota">Cifras anuales ({base.estatus[anio]}). El porcentaje es la parte del total publicado.{petroleo && tipo === 'pais' && ' Las exportaciones de petróleo no aparecen aquí: en el conjunto anual, el INEGI las publica por continente y no por país.'}{petroleo && tipo === 'producto' && ' El INEGI publica las exportaciones anuales de petróleo por continente y no por país.'}</p>
    </section>
  );
}

function Modos({ base, f }: { base: Base; f: Ficha }) {
  return (
    <section className="desglose" aria-labelledby="t-modos">
      <div className="desglose__cabeza"><h3 id="t-modos">Cómo viaja, últimos 12 meses</h3></div>
      <div className="columnas">
        {LADOS.map(([l, n]) => {
          const { filas, total } = mayores(Object.fromEntries(Object.entries(f.modos![l]).map(([k, v]) => [k, [v]])), (k) => base.modos[k]);
          return <Columna key={l} lado={l} titulo={n} filas={filas} total={total} resto={0} />;
        })}
      </div>
    </section>
  );
}

function Columna({ lado, titulo, filas, total, resto, enlace }: { lado: Lado; titulo: string; filas: Renglon[]; total: number; resto: number; enlace?: (id: string) => string | undefined }) {
  const max = filas[0]?.valor ?? 1;
  const parte = (v: number) => porciento(v / total).replace('+', '');
  return (
    <div>
      <h4><span className={`clave clave--${lado}`} />{titulo}</h4>
      {filas.length === 0 ? <p className="tenue">Sin cifras publicadas.</p> : (
        <ol className="renglones">
          {filas.map((r) => {
            const a = enlace?.(r.id);
            const c = cambio(r.valor, r.antes);
            return (
              <li key={r.id} className="renglon" title={`${r.nombre}${c === null ? '' : `. ${porciento(c)} contra el año anterior`}`}>
                <div className="renglon__texto">
                  {a ? <a href={a}>{r.nombre}</a> : <span>{r.nombre}</span>}
                </div>
                <div className="renglon__medida">
                  <span className="renglon__pista"><span className={`barra barra--${lado}`} style={{ width: `${(r.valor / max) * 100}%` }} /></span>
                  <span className="renglon__valor">{dinero(r.valor, true)}<small>{parte(r.valor)}</small></span>
                </div>
              </li>
            );
          })}
          {resto > 0 && <li className="renglon"><div className="renglon__texto tenue"><span>Los demás</span><span className="renglon__valor">{dinero(resto, true)}<small>{parte(resto)}</small></span></div></li>}
        </ol>
      )}
    </div>
  );
}
