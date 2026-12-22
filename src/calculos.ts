/** Todas las cantidades están en miles de dólares. `null`: el INEGI no publica la cifra. */
export type Serie = (number | null)[];
export type Lado = 'x' | 'm';
export type Tipo = 'pais' | 'producto' | 'aduana';

export interface Ficha {
  id: string;
  n: string;
  x: Serie;
  m: Serie;
  /** Meses con alguna parte confidencial: la suma es menor a la real. */
  falta?: Partial<Record<Lado, number[]>>;
  modos?: Record<Lado, Record<string, number>>;
}
export interface Base {
  inicio: number;
  meses: number;
  inicioPais: number;
  anios: number[];
  estatus: Record<string, string>;
  modos: Record<string, string>;
  otros: Record<string, string>;
  total: Record<Lado, number[]>;
  paises: Ficha[];
  capitulos: Ficha[];
  aduanas: Ficha[];
}
export type Partida = [clave: string, nombre: string, ultimo: number, anterior: number | null];
export interface Detalle { x: Record<string, Serie>; m: Record<string, Serie>; partidas: Record<Lado, Partida[]> }
export interface Renglon { id: string; nombre: string; valor: number; antes: number | null }

const MESES = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
export const mes = (inicio: number, i: number, corto = false) => {
  const m = MESES[i % 12];
  return `${corto ? m.slice(0, 3) : m}${corto ? '' : ' de'} ${inicio + Math.floor(i / 12)}`;
};
export const mesIso = (inicio: number, i: number) => `${inicio + Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`;

/** Suma los 12 meses que terminan en `fin`. Si alguno no se publica, no hay suma. */
export function doce(s: Serie, fin = s.length - 1): number | null {
  if (fin < 11) return null;
  let t = 0;
  for (let i = fin - 11; i <= fin; i++) {
    const v = s[i];
    if (v === null) return null;
    t += v;
  }
  return t;
}
/** Como `doce`, pero cuenta lo que sí se publica: sirve para ordenar y para no dejar vacía una ficha. */
export const doceVisible = (s: Serie, fin = s.length - 1) => s.slice(Math.max(0, fin - 11), fin + 1).reduce<number>((t, v) => t + (v ?? 0), 0);
/** Los 12 meses que terminan `atras` meses antes del último, y si les falta alguna parte por confidencialidad. */
export function ventana(f: Ficha, lado: Lado, atras = 0): { valor: number; parcial: boolean } {
  const fin = f[lado].length - 1 - atras;
  return { valor: doceVisible(f[lado], fin), parcial: (f.falta?.[lado] ?? []).some((i) => i <= fin && i > fin - 12) };
}
/** Cambio contra el año anterior. Con cifras confidenciales de por medio no se puede comparar. */
export function cambioAnual(f: Ficha, lado: Lado): number | null {
  const [a, b] = [ventana(f, lado), ventana(f, lado, 12)];
  return a.parcial || b.parcial ? null : cambio(a.valor, b.valor);
}
export const acumulada = (s: Serie): Serie => s.map((_, i) => doce(s, i));
export const cambio = (a: number | null, b: number | null) => (a === null || !b ? null : a / b - 1);
export const incompletos = (f: Ficha, lado: Lado) => (f.falta?.[lado] ?? []).filter((i) => i >= f[lado].length - 12).length;

const f1 = new Intl.NumberFormat('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
const f0 = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });
/** De miles de dólares a palabras: «698.6 mil millones». */
export function dinero(v: number | null, corto = false): string {
  if (v === null) return 'No publicado';
  const a = Math.abs(v), s = v < 0 ? '−' : '';
  // El corte va antes del redondeo: 999.96 millones no debe leerse «1,000.0 millones»
  if (a >= 999_950) return `${s}${f1.format(a / 1e6)} ${corto ? 'mil M' : 'mil millones'}`;
  if (a >= 999.5) return `${s}${a < 99_950 ? f1.format(a / 1e3) : f0.format(a / 1e3)} ${corto ? 'M' : 'millones'}`;
  return a === 0 ? '0' : `${s}${f0.format(a)} mil`;
}
export const porciento = (v: number | null) => (v === null ? '' : Math.abs(v) >= 10 ? 'más de 10 veces' : `${v > 0 ? '+' : v < 0 ? '−' : ''}${f1.format(Math.abs(v) * 100)} %`);

/** Rótulos del eje: sin el «.0» si ninguno lo necesita. */
export function rotulos(ejes: number[]): string[] {
  const t = ejes.map((v) => dinero(v, true));
  return t.every((x) => !/\.[1-9]/.test(x)) ? t.map((x) => x.replace('.0', '')) : t;
}

const llano = (t: string) => t.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
/** Busca sin acentos y por palabras sueltas; en productos también por número de capítulo. */
export function buscar(fs: Ficha[], q: string): Ficha[] {
  const partes = llano(q).split(/\s+/).filter(Boolean);
  return partes.length ? fs.filter((f) => { const t = llano(`${f.id} ${f.n}`); return partes.every((p) => t.includes(p)); }) : fs;
}
export const ordenar = (fs: Ficha[]) => {
  const peso = new Map(fs.map((f) => [f, doceVisible(f.x) + doceVisible(f.m)]));
  return [...fs].sort((a, b) => peso.get(b)! - peso.get(a)!);
};

/** Los mayores del último año, y el resto junto para que se vea cuánto queda fuera. */
export function mayores(d: Record<string, Serie>, nombre: (k: string) => string, cuantos = 10): { filas: Renglon[]; resto: number; total: number } {
  const filas = Object.entries(d)
    .map(([id, s]) => ({ id, nombre: nombre(id), valor: s.at(-1) ?? 0, antes: s.at(-2) ?? null }))
    .filter((r) => r.valor > 0)
    .sort((a, b) => b.valor - a.valor);
  const total = filas.reduce((t, r) => t + r.valor, 0);
  return { filas: filas.slice(0, cuantos), resto: filas.slice(cuantos).reduce((t, r) => t + r.valor, 0), total };
}

/** Marcas redondas para el eje, de 0 hasta cubrir el máximo. */
export function marcas(max: number, cuantas = 4): number[] {
  if (max <= 0) return [0, 1];
  const bruto = max / cuantas, p = 10 ** Math.floor(Math.log10(bruto));
  const paso = [1, 2, 2.5, 5, 10].find((k) => k * p >= bruto)! * p;
  return Array.from({ length: Math.ceil(max / paso - 1e-9) + 1 }, (_, i) => i * paso);
}

/** Tramos continuos de la línea: donde no hay dato, se corta en vez de inventar una recta. */
export function trazo(s: Serie, x: (i: number) => number, y: (v: number) => number): string {
  let d = '', abierto = false;
  s.forEach((v, i) => {
    if (v === null) { abierto = false; return; }
    d += `${abierto ? 'L' : 'M'}${x(i).toFixed(1)} ${y(v).toFixed(1)}`;
    abierto = true;
  });
  return d;
}

export function csv(inicio: number, desde: number, x: Serie, m: Serie): string {
  const l = ['mes,exportaciones_miles_usd,importaciones_miles_usd'];
  x.forEach((v, i) => l.push(`${mesIso(inicio, i + desde)},${v ?? ''},${m[i] ?? ''}`));
  return l.join('\r\n');
}

const TIPOS: Tipo[] = ['pais', 'producto', 'aduana'];
export function leerRuta(hash: string): { tipo: Tipo; id: string | null } {
  const [t, id] = hash.replace(/^#\/?/, '').split('/');
  return (TIPOS as string[]).includes(t) ? { tipo: t as Tipo, id: id && /^[\w-]+$/.test(id) ? id : null } : { tipo: 'pais', id: null };
}
