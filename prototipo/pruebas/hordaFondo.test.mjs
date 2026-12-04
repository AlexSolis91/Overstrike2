// Horda en segundo plano (2026-12-04): la partida sigue sin animaciones, cobra cada oleada, guarda cada decisión
// (se puede reconstruir igual con "Continuar") y se puede tomar de vuelta o retirarse.
import test from 'node:test';
import assert from 'node:assert/strict';
import { iniciarFondo, tomarFondo, retirarFondo, cerrarFondo, hordaEnFondo } from '../js/servicios/hordaFondo.js';
import { repetirHorda, huellaCombate } from '../js/motor/hordaReanudar.js';
import { oleada } from '../js/datos/horda/horda.js';

const RAPIDO = { decision: 0, entreOleadas: 0 };
const esperarA = async (cond, ms = 20000) => { const t = Date.now(); while (!cond()) { if (Date.now() - t > ms) throw new Error('tiempo'); await new Promise(r => setTimeout(r, 1)); } };

function nueva(equipo = ['goku', 'shaka', 'thor', 'kratos', 'naruto'], semilla = 7) {
  const o = oleada(1);
  const g = { partida: 'p1', horda: 'orcos', semilla, equipo, olas: [o.enemigos], spd: [o.spd], dec: [[]], marcas: {}, botin: { oro: 0, reliquias: [], fragmentos: 0 }, botinHasta: 0, cuenta: { col: [], reliquias: [] } };
  const { combate } = repetirHorda(g);
  const h = { partida: 'p1', horda: 'orcos', n: 1, rango: o.rango, botin: g.botin, botinHasta: 0, g };
  const cobradas = [], srv = {
    oleada: async (p, n) => { cobradas.push(n); return { oro: 100 * n, fragmentos: 0, trofeos: 1, reliquia: n % 3 ? null : { reliquia: 'x' } }; },
    guardar: async () => null,
    terminar: async () => ({ oleada: h.n - 1, record: 9 }),
  };
  return { combate, h, g, srv, cobradas };
}

test('Juega sola hasta caer, cobra cada oleada una vez y la partida guardada se reconstruye igual', async () => {
  const { combate, h, g, srv, cobradas } = nueva();
  iniciarFondo({ combate, h, srv, ritmo: RAPIDO });
  await esperarA(() => hordaEnFondo()?.estado === 'fin');
  const f = hordaEnFondo();
  assert.ok(h.n >= 2, `oleada ${h.n}`);
  assert.deepEqual(cobradas, Array.from({ length: h.n - 1 }, (_, i) => i + 1));
  assert.equal(h.botin.oro, cobradas.reduce((s, n) => s + 100 * n, 0));
  assert.equal(f.resultado.retirado, false);
  const rep = repetirHorda(structuredClone(g));          // "Continuar partida" llega al mismo punto
  assert.equal(huellaCombate(rep.combate), huellaCombate(combate));
  cerrarFondo();
  assert.equal(hordaEnFondo(), null);
});

test('Ver: entrega el combate en un punto de decisión; Retirarse: cierra con el botín', async () => {
  const a = nueva();
  iniciarFondo({ combate: a.combate, h: a.h, srv: a.srv, ritmo: { decision: 5, entreOleadas: 5 } });
  await esperarA(() => a.g.dec.flat().length >= 3);
  const t = tomarFondo();
  assert.ok(t && t.combate.esperando && !t.combate.esperando.fin);
  assert.equal(hordaEnFondo(), null);
  const n = a.g.dec.flat().length;
  await new Promise(r => setTimeout(r, 40));
  assert.equal(a.g.dec.flat().length, n, 'ya no juega por detrás');

  const b = nueva(undefined, 11);
  iniciarFondo({ combate: b.combate, h: b.h, srv: b.srv, ritmo: { decision: 5, entreOleadas: 5 } });
  await esperarA(() => b.g.dec.flat().length >= 2);
  assert.ok(await retirarFondo());
  assert.equal(hordaEnFondo().estado, 'fin');
  assert.equal(hordaEnFondo().resultado.retirado, true);
  cerrarFondo();
});
