// Ragnar Lothbrok (2026-12-02): líder que baja cooldowns con cada Sangrado/Hemorragia, pasiva que lo revive si cae un aliado,
// Contraataque y turno extra al convertir en Hemorragia, y Over que elimina por debajo del 50% o repite Tormenta del Norte.
import test from 'node:test';
import assert from 'node:assert/strict';
import { combate, jugar, porId, estado } from './util.mjs';

const rg = c => c.personajes.find(p => p.id === 'ragnar-lothbrok');
const listo = (c, p) => jugar(c, cc => cc.esperando?.id === p.uid);
const aguante = (p, hp = 1e6) => { p.base = { ...p.base, hp }; p.hp = hp; p.pasiva = null; p.estados = []; p.extra = { ...p.extra, evasion: -1, block: -9, res: -9, critRate: -9 }; };
const sinLider = () => ({ ...porId('ragnar-lothbrok'), lider: null });
// ficha con los efectos de Sangrado seguros
const seguro = () => { const d = structuredClone(sinLider()); for (const m of d.movimientos) for (const e of m.efectos) if (e.accion.id === 'bleed') e.accion.prob = 1; return d; };

function partida(def, rivales = ['aldebaran', 'kratos'], semilla = 3) {
  const c = combate([def, 'batman'], rivales, { semilla });
  const r = rg(c), en = c.personajes.filter(x => x.lado === 'rival');
  aguante(r); r.pasiva = def.pasiva; for (const x of en) aguante(x);
  listo(c, r);
  for (const x of en) { x.hp = c.stats(x).hp; x.estados = []; }
  return { c, r, en };
}

test('Líder: cada Sangrado o Hemorragia a un enemigo baja 1 un cooldown de su equipo', () => {
  const { c, r, en } = partida(porId('ragnar-lothbrok'));
  for (const x of c.personajes.filter(y => y.lado === 'jugador')) x.cds = { basico: 0, especial: 0, over: 0 };
  r.cds.over = 8;
  for (const x of en) x.estados.push({ id: 'bleed', valor: .001, fuente: r.uid });
  const ev = c.actuar({ categoria: 'especial' }).eventos;
  const propios = ev.slice(0, ev.findIndex(e => e.t === 'movimientoFin'));
  const dots = propios.filter(e => e.t === 'dot' && ['bleed', 'hemo'].includes(e.tipo)).length;
  const bajas = propios.filter(e => e.t === 'extension' && /−1 cooldown/.test(e.texto)).length;
  assert.ok(dots > 0 && bajas > 0, `dots ${dots} bajas ${bajas}`);
  assert.equal(bajas, dots);
});

test('Pasiva: muerto, revive con 50% cuando cae un aliado, aunque sea el último vivo, y más de una vez', () => {
  for (const extra of [[], ['thor']]) {
    const c = combate([sinLider(), 'batman', ...extra], ['kratos'], { semilla: 3 });
    const r = rg(c), k = c.personajes.find(x => x.lado === 'rival'), otros = c.personajes.filter(x => x.lado === 'jugador' && x !== r);
    for (const o of otros) { aguante(o, 100); o.hp = 1e-3; }
    k.base = { ...k.base, dmg: 1e6, spd: 999 };
    const a = jugar(c, cc => cc.esperando?.id === k.uid && !cc.fin);
    if (a.fin) continue;
    for (const o of otros) o.estados = [];
    r.hp = 0; r.muerto = true;
    const ev = c.actuar({ categoria: 'basico', objetivo: otros[0].uid }).eventos;
    assert.ok(ev.some(e => e.t === 'muerte' && e.a === otros[0].uid), 'cayó el aliado');
    assert.ok(ev.some(e => e.t === 'revivir' && e.a === r.uid), 'Ragnar volvió');
    assert.ok(!ev.some(e => e.t === 'fin'), 'la partida sigue');
    assert.ok(Math.abs(r.hp / c.stats(r).hp - .5) < .01);
  }
});

test('Furia Pagana: solo si convierte en Hemorragia gana Contraataque', () => {
  let con = 0, sin = 0;
  for (let s = 1; s <= 30; s++) {
    const { c, r, en } = partida(seguro(), undefined, s);
    en[0].estados.push({ id: 'bleed', valor: .001, fuente: r.uid });
    c.actuar({ categoria: 'basico', objetivo: en[0].uid });
    const hemo = !!estado(en[0], 'hemo');
    assert.equal(!!estado(r, 'counter'), hemo, `semilla ${s}`);
    if (hemo) con++; else sin++;
  }
  assert.ok(con && sin, `${con}/${sin}`);
});

test('Tormenta del Norte: 4 golpes y máximo 1 turno extra por uso, solo con Hemorragia nueva', () => {
  let con = 0;
  for (let s = 1; s <= 30; s++) {
    const { c, r, en } = partida(seguro(), undefined, s);
    r.cds.especial = 0;
    const ev = c.actuar({ categoria: 'especial' }).eventos;
    const mios = ev.slice(0, ev.findIndex(e => e.t === 'movimientoFin' && e.id === r.uid) + 1);
    assert.equal(mios.filter(e => e.t === 'golpe' && e.de === r.uid).length, 4);
    const hemo = en.some(x => estado(x, 'hemo')), extra = mios.filter(e => e.t === 'turnoExtraGanado' && e.id === r.uid).length;
    assert.equal(extra, hemo ? 1 : 0, `semilla ${s}`);
    con += extra;
  }
  assert.ok(con > 0);
});

test('Águila de Sangre: elimina por debajo del 50%; a un jefe no', () => {
  for (const jefe of [false, true]) {
    const { c, r, en } = partida(sinLider());
    en[0].hp = .49 * c.stats(en[0]).hp; if (jefe) en[0].jefe = { furia: true, umbral: 0, dmgPct: 0, spdPct: 0 };
    r.cds.over = 0;
    c.actuar({ categoria: 'over', objetivo: en[0].uid });
    assert.equal(en[0].muerto, !jefe);
  }
});

test('Águila de Sangre: si no muere, 12 golpes solo a enemigos que sangran; si nadie sangra, ninguno; si muere, ninguno', () => {
  for (const caso of ['sangra', 'nadie', 'muere']) {
    const { c, r, en } = partida(sinLider());
    const sangra = en[1];
    if (caso !== 'nadie') sangra.estados.push({ id: 'bleed', valor: 1e-6, fuente: r.uid });
    if (caso === 'muere') en[0].hp = .3 * c.stats(en[0]).hp;
    r.cds.over = 0; r.cds.especial = 2;
    const ev = c.actuar({ categoria: 'over', objetivo: en[0].uid }).eventos;
    const i = ev.findIndex(e => e.t === 'golpe' && e.de === r.uid), fin = ev.findIndex(e => e.t === 'movimientoFin' && e.id === r.uid && ev.slice(0, ev.indexOf(e)).filter(x => x.t === 'movimiento' && x.id === r.uid).length === (caso === 'sangra' ? 2 : 1));
    const g = ev.slice(i + 1, fin).filter(e => e.t === 'golpe' && e.de === r.uid);
    assert.equal(g.length, caso === 'sangra' ? 12 : 0, caso);
    assert.ok(g.every(e => e.a === sangra.uid));
    if (caso === 'sangra') assert.ok(ev.filter(e => e.t === 'turnoExtraGanado' && e.id === r.uid).length <= 1);
  }
});
