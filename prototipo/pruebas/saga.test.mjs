// Explosión de Galaxias (2026-11-21): golpe de 25% del HP máx. de cada enemigo × (1 + Daño/1000); después todo el daño
// causado se reparte otra vez al azar entre los enemigos. Con Mega Provocación el tanque recibe un golpe calculado con
// el HP de todos los enemigos.
import test from 'node:test';
import assert from 'node:assert/strict';
import { combate, jugar, porId } from './util.mjs';

const sg = c => c.personajes.find(p => p.id === 'saga');
const listo = (c, p) => jugar(c, cc => cc.esperando?.id === p.uid);
const preparar = (x, hp) => {                      // sin Armadura, esquiva ni bloqueo, y mucho HP para que nadie muera
  x.base = { ...x.base, hp }; x.hp = 1e9; x.permanente.hp = 0;
  x.estados = x.estados.filter(e => e.permanente);
  x.extra = { ...x.extra, evasion: -1, block: -1, armor: -9 };
};
const golpes = (r, s) => r.eventos.filter(e => e.t === 'golpe' && e.de === s.uid);
const extra = (r, s) => r.eventos.filter(e => e.t === 'danoEfecto' && e.de === s.uid && e.color === 0xfde68a).reduce((t, e) => t + e.dano + e.escudo, 0);

function partida(megaTaunt = false) {
  const c = combate([{ ...porId('saga'), lider: null }], ['kratos', 'kratos'], { semilla: 3 });
  const s = sg(c), [k1, k2] = c.personajes.filter(x => x.lado === 'rival');
  listo(c, s);
  s.extra = { ...s.extra, critRate: -9 };
  preparar(k1, 1000); preparar(k2, 3000);
  for (const k of [k1, k2]) k.hp = c.stats(k).hp;
  if (megaTaunt) k1.estados.push({ id: 'megaTaunt', dur: 2, fuente: k1.uid });
  s.cds.over = 0;
  return { c, s, k1, k2, r: c.actuar({ categoria: 'over' }) };
}

test('Explosión de Galaxias: 25% del HP máx. de cada objetivo × (1 + Daño/1000)', () => {
  const { c, s, k1, k2, r } = partida();
  const g = golpes(r, s), d = x => g.filter(e => e.a === x.uid).reduce((t, e) => t + e.dano + e.escudo, 0);
  const mult = 1 + c.stats(s).dmg / 1000;
  assert.ok(Math.abs(d(k1) - .25 * c.stats(k1).hp * mult) < 1e-6, `k1 ${d(k1)} vs ${.25 * c.stats(k1).hp * mult}`);
  assert.ok(Math.abs(d(k2) - .25 * c.stats(k2).hp * mult) < 1e-6, 'proporcional al HP de cada objetivo');
});

test('Explosión de Galaxias: todo el daño causado se reparte otra vez entre los enemigos', () => {
  const { s, r } = partida();
  const total = golpes(r, s).reduce((t, e) => t + e.dano + e.escudo, 0);
  assert.ok(total > 0);
  assert.ok(Math.abs(extra(r, s) - total) < 1, `${extra(r, s)} vs ${total}`);   // sin Armadura: llega completo
});

test('Explosión de Galaxias con Mega Provocación: el tanque recibe un golpe calculado con el HP de todos', () => {
  const normal = partida(), mega = partida(true);
  const d = (p, x) => golpes(p.r, p.s).filter(e => e.a === x.uid).reduce((t, e) => t + e.dano + e.escudo, 0);
  assert.equal(golpes(mega.r, mega.s).filter(e => e.a === mega.k2.uid).length, 0, 'solo golpea al tanque');
  const hp = x => mega.c.stats(x).hp;
  assert.ok(Math.abs(d(mega, mega.k1) / d(normal, normal.k1) - (hp(mega.k1) + hp(mega.k2)) / hp(mega.k1)) < 1e-6, 'HP de los dos');
});

test('Explosión de Galaxias: empieza y se recarga en 7, en las dos formas', () => {
  const s = porId('saga');
  const o = s.movimientos.find(m => m.categoria === 'over'), oo = s.transformacion.movimientos.find(m => m.categoria === 'over');
  assert.equal(o.cd, 7); assert.equal(o.cdInicial, 7); assert.equal(oo.cd, 7);
  assert.deepEqual(o.baseHpObjetivo, oo.baseHpObjetivo);
  assert.ok(!o.bonoContra && !oo.bonoContra, 'sin el +30% contra Confusión/Posesión');
});
