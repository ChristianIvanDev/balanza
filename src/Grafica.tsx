import { useEffect, useRef, useState } from 'react';
import { dinero, marcas, mes, rotulos, trazo, type Serie } from './calculos';

const ALTO = 280, ARRIBA = 14, ABAJO = 26, DER = 112, DER_CHICO = 12;

/** Exportaciones e importaciones en el tiempo. Se recorre con el puntero o con las flechas. */
export function Grafica({ x, m, inicio, desde, titulo }: { x: Serie; m: Serie; inicio: number; desde: number; titulo: string }) {
  const caja = useRef<HTMLDivElement>(null);
  const [medida, setMedida] = useState({ w: 700, h: ALTO });
  const [i, setI] = useState<number | null>(null);
  useEffect(() => {
    const o = new ResizeObserver(([e]) => {
      const svg = e.target.querySelector('svg');
      setMedida({ w: e.contentRect.width, h: svg?.clientHeight || ALTO });
    });
    o.observe(caja.current!);
    return () => o.disconnect();
  }, []);

  const { w, h } = medida;
  const n = x.length;
  const primero = Math.max(0, [...x.keys()].find((k) => x[k] !== null || m[k] !== null) ?? 0);
  const der = w < 520 ? DER_CHICO : DER;
  const ejes = marcas(Math.max(1, ...x.map((v) => v ?? 0), ...m.map((v) => v ?? 0)));
  const rot = rotulos(ejes);
  const izq = 14 + Math.max(...rot.map((t) => t.length)) * 6.4;
  const px = (k: number) => izq + ((k - primero) / Math.max(1, n - 1 - primero)) * (w - izq - der);
  const py = (v: number) => ARRIBA + (1 - v / ejes.at(-1)!) * (h - ARRIBA - ABAJO);
  const cada = Math.ceil(((n - primero) / 12) / Math.max(2, Math.floor((w - izq - der) / 58)));
  const anios = Array.from({ length: n }, (_, k) => k).filter((k) => k >= primero && (k + desde) % 12 === 0 && ((k + desde) / 12) % cada === 0);

  const mover = (e: React.PointerEvent<SVGSVGElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const k = primero + Math.round(((e.clientX - r.left - izq) / (w - izq - der)) * (n - 1 - primero));
    setI(Math.min(n - 1, Math.max(primero, k)));
  };
  const tecla = (e: React.KeyboardEvent) => {
    const paso = { ArrowLeft: -1, ArrowRight: 1, PageUp: -12, PageDown: 12, Home: -n, End: n }[e.key];
    if (e.key === 'Escape') setI(null);
    if (!paso) return;
    e.preventDefault();
    setI((v) => Math.min(n - 1, Math.max(primero, (v ?? n - 1) + paso)));
  };

  // Rótulos al final de cada línea, separados si quedan encimados
  const fin = ([['x', 'Exportaciones', x.at(-1)], ['m', 'Importaciones', m.at(-1)]] as const).flatMap(([k, t, v]) => (v === null || v === undefined ? [] : [{ k, t, y: py(v) }])).sort((a, b) => a.y - b.y);
  if (fin.length === 2 && fin[1].y - fin[0].y < 17) {
    const c = Math.min((fin[0].y + fin[1].y) / 2, h - ABAJO - 9);
    fin[0].y = c - 8.5;
    fin[1].y = c + 8.5;
  }
  const lectura = i === null ? '' : `${mes(inicio, i + desde)}: exportaciones ${dinero(x[i])}, importaciones ${dinero(m[i])}`;

  return (
    <div className="grafica" ref={caja}>
      <svg viewBox={`0 0 ${w} ${h}`} tabIndex={0} role="img" aria-label={`${titulo}. Usa las flechas para recorrer los meses.`} onPointerMove={mover} onPointerDown={mover} onPointerLeave={() => setI(null)} onKeyDown={tecla} onBlur={() => setI(null)}>
        {ejes.map((v, j) => (
          <g key={v}>
            <line className="reja" x1={izq} x2={w - der} y1={py(v)} y2={py(v)} />
            <text x={izq - 8} y={py(v) + 4} textAnchor="end">{rot[j]}</text>
          </g>
        ))}
        {anios.map((k) => <text key={k} x={px(k)} y={h - 6} textAnchor={px(k) < izq + 14 ? 'start' : 'middle'}>{inicio + (k + desde) / 12}</text>)}
        <path className="linea linea--m" d={trazo(m, px, py)} />
        <path className="linea linea--x" d={trazo(x, px, py)} />
        {w >= 520 && fin.map((f) => <text key={f.k} className="rotulo" x={w - der + 10} y={f.y + 4}>{f.t}</text>)}
        {i !== null && (
          <g>
            <line className="cruz" x1={px(i)} x2={px(i)} y1={ARRIBA} y2={h - ABAJO} />
            {m[i] !== null && <circle className="punto punto--m" cx={px(i)} cy={py(m[i]!)} r="5" />}
            {x[i] !== null && <circle className="punto punto--x" cx={px(i)} cy={py(x[i]!)} r="5" />}
          </g>
        )}
      </svg>
      {i !== null && (
        <div className="globo" style={px(i) > w / 2 ? { right: w - px(i) + 12 } : { left: px(i) + 12 }}>
          <p>{mes(inicio, i + desde)}</p>
          <div><span className="clave clave--linea clave--x" /><strong>{dinero(x[i])}</strong><span>exportaciones</span></div>
          <div><span className="clave clave--linea clave--m" /><strong>{dinero(m[i])}</strong><span>importaciones</span></div>
        </div>
      )}
      <p className="oculto" aria-live="polite">{lectura}</p>
    </div>
  );
}
