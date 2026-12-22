import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { acumulada, buscar, cambio, cambioAnual, csv, dinero, doce, doceVisible, incompletos, leerRuta, marcas, mayores, mes, ordenar, porciento, rotulos, trazo, ventana, type Base, type Detalle, type Ficha } from './calculos';

const f = (id: string, n: string, x: Ficha['x'], m: Ficha['m'] = x): Ficha => ({ id, n, x, m });

describe('sumas', () => {
  const s = Array.from({ length: 14 }, (_, i) => i + 1);
  it('suma los últimos 12 meses', () => {
    expect(doce(s)).toBe(102);
    expect(doce(s, 10)).toBeNull();
    expect(acumulada(s).slice(10)).toEqual([null, 78, 90, 102]);
  });
  it('un mes sin publicar no se toma como cero', () => {
    const t = [...s.slice(0, 13), null];
    expect(doce(t)).toBeNull();
    expect(doceVisible(t)).toBe(88);
  });
  it('cambio contra nada no es infinito', () => {
    expect(cambio(5, 0)).toBeNull();
    expect(cambio(null, 5)).toBeNull();
    expect(cambio(6, 5)).toBeCloseTo(0.2);
  });
  it('los meses incompletos solo cuentan en los últimos 12', () => expect(incompletos({ ...f('a', 'A', s), falta: { x: [0, 1, 2, 13] } }, 'x')).toBe(2));
});

describe('confidencialidad', () => {
  const g = (falta: number[]): Ficha => ({ ...f('a', 'A', Array.from({ length: 24 }, (_, i) => (i < 12 ? 1 : 2))), falta: { x: falta } });
  it('no compara años con partes sin publicar', () => {
    expect(cambioAnual(g([]), 'x')).toBe(1);
    expect(cambioAnual(g([20]), 'x')).toBeNull();
    expect(cambioAnual(g([3]), 'x')).toBeNull();
    expect(cambioAnual(g([3]), 'm')).toBe(1);
  });
  it('avisa si a la suma le falta algo', () => {
    expect(ventana(g([3]), 'x')).toEqual({ valor: 24, parcial: false });
    expect(ventana(g([3]), 'x', 12)).toEqual({ valor: 12, parcial: true });
  });
});

describe('texto', () => {
  it.each([[698_600_000, '698.6 mil millones'], [-1_234_000, '−1.2 mil millones'], [999_960, '1.0 mil millones'], [523_400, '523 millones'], [12_340, '12.3 millones'], [999.4, '999 mil'], [0, '0'], [null, 'No publicado']])('%s → %s', (v, t) => expect(dinero(v)).toBe(t));
  it('por ciento', () => {
    expect(porciento(0.153)).toBe('+15.3 %');
    expect(porciento(-0.02)).toBe('−2.0 %');
    expect(porciento(40)).toBe('más de 10 veces');
  });
  it('mes', () => expect([mes(2012, 0), mes(2012, 177), mes(2012, 177, true)]).toEqual(['enero de 2012', 'octubre de 2026', 'oct 2026']));
  it('csv deja vacío lo que no se publica', () => expect(csv(2012, 11, [1, null], [2, 3])).toBe('mes,exportaciones_miles_usd,importaciones_miles_usd\r\n2012-12,1,2\r\n2013-01,,3'));
});

describe('lista', () => {
  const fs = [f('MEX', 'Perú', [1]), f('87', 'Vehículos terrestres y sus partes', [9])];
  it('busca sin acentos, por palabras y por número', () => {
    expect(buscar(fs, 'peru').map((x) => x.id)).toEqual(['MEX']);
    expect(buscar(fs, 'partes vehiculos').map((x) => x.id)).toEqual(['87']);
    expect(buscar(fs, '87')).toHaveLength(1);
    expect(buscar(fs, ' ')).toHaveLength(2);
  });
  it('ordena por tamaño', () => expect(ordenar(fs)[0].id).toBe('87'));
  it('junta lo que no cabe', () => {
    const r = mayores({ a: [1, 5], b: [1, null], c: [2, 9], d: [0, 1] }, (k) => k, 2);
    expect(r).toMatchObject({ resto: 1, total: 15 });
    expect(r.filas.map((x) => x.id)).toEqual(['c', 'a']);
  });
});

describe('gráfica', () => {
  it('el eje empieza en cero, es redondo y cubre el máximo', () => {
    expect(marcas(86)).toEqual([0, 25, 50, 75, 100]);
    expect(marcas(100)).toEqual([0, 25, 50, 75, 100]);
    expect(marcas(0)).toEqual([0, 1]);
  });
  it('los rótulos quitan el .0 solo si ninguno lo necesita', () => {
    expect(rotulos([0, 2e7, 4e7])).toEqual(['0', '20 mil M', '40 mil M']);
    expect(rotulos([0, 2500, 5000])).toEqual(['0', '2.5 M', '5.0 M']);
  });
  it('la línea se corta donde no hay dato', () => expect(trazo([1, null, 2, 3], (i) => i, (v) => v)).toBe('M0.0 1.0M2.0 2.0L3.0 3.0'));
});

it('la ruta solo acepta lo que conoce', () => {
  expect(leerRuta('#producto/87')).toEqual({ tipo: 'producto', id: '87' });
  expect(leerRuta('#pais/../../x')).toEqual({ tipo: 'pais', id: null });
  expect(leerRuta('')).toEqual({ tipo: 'pais', id: null });
});

describe('los datos publicados', () => {
  const abrir = <T,>(r: string) => JSON.parse(readFileSync(new URL(`../public/datos/${r}`, import.meta.url), 'utf8')) as T;
  const b = abrir<Base>('base.json');
  it('países, productos y aduanas suman el total oficial de cada mes', () => {
    for (const lado of ['x', 'm'] as const)
      for (const [fs, desde, tol] of [[b.paises, b.inicioPais, 0.01], [b.capitulos, 0, 0.005], [b.aduanas, 0, 0.005]] as const)
        for (let i = desde; i < b.meses; i++) {
          const suma = fs.reduce((t, x) => t + (x[lado][i - desde] ?? 0), 0);
          expect(Math.abs(suma / b.total[lado][i] - 1)).toBeLessThan(tol);
        }
  });
  it('cada ficha tiene su serie completa y su detalle', () => {
    for (const [fs, carpeta, n] of [[b.paises, 'pais', b.meses - b.inicioPais], [b.capitulos, 'capitulo', b.meses]] as const) {
      expect(fs.every((x) => x.x.length === n && x.m.length === n)).toBe(true);
      expect(readdirSync(new URL(`../public/datos/${carpeta}`, import.meta.url)).sort()).toEqual(fs.map((x) => `${x.id}.json`).sort());
    }
    expect(b.aduanas.every((x) => x.x.length === b.meses)).toBe(true);
  });
  it('todo capítulo del detalle tiene nombre', () => {
    const ids = new Set(b.capitulos.map((x) => x.id));
    for (const p of b.paises) {
      const d = abrir<Detalle>(`pais/${p.id}.json`);
      expect([...Object.keys(d.x), ...Object.keys(d.m)].filter((k) => !ids.has(k))).toEqual([]);
    }
  });
  it('el detalle anual por país coincide con la serie mensual', () => {
    // Importaciones: las exportaciones de petróleo no vienen por país en el anual.
    const d = abrir<Detalle>('pais/CHN.json');
    const china = b.paises.find((x) => x.id === 'CHN')!;
    b.anios.forEach((a, j) => {
      const anual = Object.values(d.m).reduce((t, s) => t + (s[j] ?? 0), 0);
      const de = (a - b.inicio) * 12 - b.inicioPais;
      const mensual = china.m.slice(de, de + 12).reduce<number>((t, v) => t + (v ?? 0), 0);
      expect(Math.abs(anual / mensual - 1)).toBeLessThan(0.01);
    });
  });
});
