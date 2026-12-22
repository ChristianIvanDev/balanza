<img src="public/favicon.svg" width="72" height="72" alt="">

# Balanza

**Con quién comercia México, qué vende, qué compra y por qué aduana.** Un explorador de los datos abiertos del INEGI: 239 países y territorios, 97 capítulos de productos y 25 aduanas, mes por mes.

**Ábrelo:** https://christianivandev.github.io/balanza/

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/principal-oscuro.png">
  <img alt="Balanza con Estados Unidos: exportaciones e importaciones de cada mes y los productos que más se comercian" src="docs/principal-claro.png">
</picture>

## Qué puedes ver

- Exportaciones, importaciones y saldo de cada país, producto o aduana, por mes o en sumas de 12 meses.
- Qué se comercia con cada país y con quién se comercia cada producto, por capítulo y por partida.
- Cómo viaja: por carretera, mar, tren o aire.
- La tabla detrás de cada gráfica, y su descarga en CSV. Cada vista tiene su propio enlace.

## De dónde salen los datos

Fuente: INEGI, [Balanza Comercial de Mercancías de México](https://www.inegi.org.mx/programas/comext/), cifras a octubre de 2026, usadas según sus [términos de libre uso](https://www.inegi.org.mx/inegi/terminos.html). El INEGI no participa ni respalda este proyecto.

Balanza transforma esos datos: los suma, los reordena y los pasa a miles de dólares. No estima ni rellena nada.

- **Lo confidencial se queda sin valor.** Si a una suma le falta una parte, la página lo dice y no calcula su cambio anual.
- **Las cifras recientes cambian.** El INEGI las corrige después de publicarlas.
- **El petróleo exportado** no viene por país en el conjunto anual, solo por continente. Por eso falta en el desglose de productos de cada país.
- **Los capítulos 98 y 99** se juntan en «Productos no clasificados», como en el conjunto mensual.

## Cómo se revisan

`scripts/datos.py` se detiene si algo no cuadra con el total oficial: capítulos y aduanas en cada mes (tolerancia de 0.5 %), países en cada mes (1 %) y el conjunto anual en cada año (0.5 %). Las pruebas repiten la revisión mensual sobre los archivos publicados.

## Actualizar

El INEGI publica cada mes. La actualización es manual: baja los cuatro conjuntos (unos 130 MB el mayor), los revisa y reescribe `public/datos`. Usa una carpeta vacía, porque los archivos que ya estén ahí no se vuelven a bajar.

```bash
mkdir inegi-nuevo
npm run datos -- inegi-nuevo
npm test
```

Solo necesita Python 3.10 o posterior, sin paquetes. Después hay que cambiar la fecha de las cifras en este archivo.

## Desarrollo

```bash
npm install
npm run dev
npm test
```

React y TypeScript, con las gráficas en SVG propio. Es una página estática: no tiene servidor, cuentas ni rastreo.

## Licencia

El código es [MIT](LICENSE). Los datos son del INEGI y se rigen por sus términos.
