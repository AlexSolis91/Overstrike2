// Nakime (2026-12-03): inmune a golpes ST y multigolpe, desvía ataques ST, Confusión que hace atacar a los suyos,
// Arte de Sangre (pasa debuffs y reparte buffs) y Colapso (intercambia % de HP por posición).
import test from 'node:test';
import assert from 'node:assert/strict';
import { combate, jugar, porId, estado } from './util.mjs';

const nk = c => c.personajes.find(p => p.id === 'nakime');
const listo = (c, p) => { if (c.esperando?.id !== p.uid) jugar(c, cc => cc.esperando?.id === p.uid); };
const aguante = p => { p.base = { ...p.base, hp: 1e6 }; p.hp = 1e6; p.pasiva = null; p.lider = null; p.estados = []; p.extra = { ...p.extra, evasion: -1, block: -9, res: -9, critRate: -9 }; };

function partida(rivales = ['aldebaran', 'kratos'], semilla = 3, pasiva = {}) {
  const c = combate(['nakime', 'batman'], rivales, { semilla });
  for (const p of c.personajes) aguante(p);
  const n = nk(c), en = c.personajes.filter(x => x.lado === 'rival'), al = c.personajes.find(x => x.id === 'batman');
  n.pasiva = { ...porId('nakime').pasiva, desviarST: null, ...pasiva };
  listo(c, n);
  for (const p of c.personajes) { p.hp = c.stats(p).hp; p.estados = []; p.escudo = 0; }
  return { c, n, en, al };
}
// el rival ataca con un movimiento dado
function atacan(mov, { pasiva = {}, solo = false, semilla = 3 } = {}) {
  const { c, n, en, al } = partida(undefined, semilla, pasiva);
  en[1].movimientos = [{ categoria: 'basico', nombre: 'X', cd: 0, escala: 'dano', estilo: 'melee', color: 0, ...mov }];
  listo(c, en[1]);
  for (const p of c.personajes) { p.hp = c.stats(p).hp; p.estados = []; }
  if (solo) { al.hp = 0; al.muerto = true; }
  const ev = c.actuar({ categoria: 'basico', objetivo: mov.objetivo === 'enemigo' ? n.uid : null }).eventos;
  const k = ev.findIndex(e => e.t === 'movimientoFin' && e.id === en[1].uid);
  return { c, n, en, al, ev: ev.slice(0, k + 1) };
}
const golpes = (ev, uid) => ev.filter(e => e.t === 'golpe' && e.a === uid);

test('Inmune al daño ST, multigolpe y al azar; el área sí la daña; sus efectos sí entran', () => {
  for (const [mov, dana] of [[{ objetivo: 'enemigo', pct: 1 }, false], [{ objetivo: 'enemigo', pct: 1, golpes: 3 }, false],
    [{ objetivo: 'azar', pct: 1, golpes: 8 }, false], [{ objetivo: 'todosEnemigos', pct: 1, golpes: 2 }, true]]) {
    const { n, ev } = atacan({ ...mov, efectos: [{ accion: { tipo: 'efecto', id: 'weaken', dur: 2, irresistible: true } }] });
    const g = golpes(ev, n.uid);
    assert.ok(g.length);
    assert.equal(g.some(e => e.dano > 0), dana, JSON.stringify(mov));
    assert.ok(estado(n, 'weaken'));
  }
});

test('Si es la última viva pierde la inmunidad; eliminarSiHp no la alcanza mientras es inmune', () => {
  const { n, ev } = atacan({ objetivo: 'enemigo', pct: 1 }, { solo: true });
  assert.ok(golpes(ev, n.uid)[0].dano > 0);
  const r = atacan({ objetivo: 'enemigo', pct: 1, efectos: [{ accion: { tipo: 'eliminarSiHp', hpMenor: 2 } }] });
  assert.ok(!r.n.muerto);
});

test('Desvío: ~25% de los ataques ST caen en el equipo atacante; los multigolpe nunca', () => {
  let d = 0;
  for (let s = 1; s <= 120; s++) {
    const { en, ev } = atacan({ objetivo: 'enemigo', pct: 1 }, { pasiva: { desviarST: porId('nakime').pasiva.desviarST }, semilla: s });
    if (ev.some(e => e.t === 'golpe' && en.some(x => x.uid === e.a))) d++;
  }
  assert.ok(d > 15 && d < 48, String(d));
  for (let s = 1; s <= 30; s++) {
    const { en, ev } = atacan({ objetivo: 'enemigo', pct: 1, golpes: 2 }, { pasiva: { desviarST: { prob: 1 } }, semilla: s });
    assert.ok(!ev.some(e => e.t === 'golpe' && en.some(x => x.uid === e.a)));
  }
});

test('Nota del Biwa: el confundido ataca a los suyos y gasta el cooldown; sin Confusión o contra jefe, no', () => {
  for (const caso of ['st', 'aoe', 'azar', 'limpio', 'jefe']) for (let s = 1; s <= 5; s++) {
    const { c, n, en, al } = partida(undefined, s), t = en[0];
    t.movimientos = [{ categoria: 'especial', nombre: 'X', cd: 3, pct: 1, escala: 'dano', estilo: 'melee', color: 0, efectos: [],
      objetivo: caso === 'aoe' ? 'todosEnemigos' : caso === 'azar' ? 'azar' : 'enemigo', golpes: caso === 'azar' ? 4 : 1 }];
    t.cds = { basico: 0, especial: 0, over: 0 };
    if (caso !== 'limpio') t.estados.push({ id: 'confuse', dur: 2 });
    if (caso === 'jefe') t.jefe = { furia: true, umbral: 0, dmgPct: 0, spdPct: 0 };
    const ev = c.actuar({ categoria: 'basico', objetivo: t.uid }).eventos;
    const i = ev.findIndex(e => e.t === 'movimiento' && e.id === t.uid && e.forzado);
    if (caso === 'limpio' || caso === 'jefe') { assert.equal(i, -1, caso); continue; }
    assert.ok(i > 0, caso);
    const fin = ev.findIndex((e, k) => k > i && e.t === 'movimientoFin'), g = ev.slice(i, fin).filter(e => e.t === 'golpe');
    assert.equal(g.length, { st: 1, aoe: 2, azar: 4 }[caso]);
    assert.ok(g.every(e => e.a !== n.uid && e.a !== al.uid && e.dano > 0));
    assert.ok(t.cds.especial >= 2);
  }
});

test('Arte de Sangre: pasa los debuffs y reparte los buffs; lo permanente no se mueve', () => {
  const { c, n, en, al } = partida();
  n.cds.especial = 0;
  al.estados.push({ id: 'weaken', dur: 2, fuente: en[0].uid }, { id: 'poison', valor: .07, dur: 3, fuente: en[0].uid });
  n.estados.push({ id: 'hemo', valor: .05, fuente: en[0].uid });
  en[0].estados.push({ id: 'haste', dur: 2 }, { id: 'taunt', permanente: true });
  en[1].estados.push({ id: 'shield', valor: 100, dur: 2 });
  const snap = []; const ev = c.actuar({ categoria: 'especial' }).eventos; snap.push(ev.length);
  const antes = ev.slice(0, ev.findIndex(e => e.t === 'movimientoFin'));
  for (const id of ['weaken', 'poison', 'hemo']) assert.ok(antes.some(e => e.t === 'efecto' && e.id === id && en.some(x => x.uid === e.a)), id);
  assert.ok(!estado(al, 'weaken') && !estado(al, 'poison') && !estado(n, 'hemo'));
  assert.ok(estado(en[0], 'taunt') && !estado(en[0], 'haste') && !estado(en[1], 'shield'));
  assert.equal(antes.filter(e => e.t === 'extension').length, 2);
});

test('Colapso: cambia % de HP por posición, no con muertos ni jefes (cura 10% a cada aliado), y 3 Notas del Biwa', () => {
  for (const jefe of [false, true]) {
    const { c, n, en, al } = partida();
    n.cds.over = 0; n.movimientos = n.movimientos.map(x => x.categoria === 'basico' ? { ...x, pct: 1e-6 } : x);
    const m = p => c.stats(p).hp;
    n.hp = .2 * m(n); en[0].hp = .9 * m(en[0]); al.hp = .5 * m(al);
    en[1].hp = 0; en[1].muerto = true;
    if (jefe) { en[0].jefe = { furia: true, umbral: 0, dmgPct: 0, spdPct: 0 }; }
    const ev = c.actuar({ categoria: 'over' }).eventos;
    assert.equal(ev.filter(e => e.t === 'movimiento' && e.id === n.uid && e.categoria === 'basico').length, 3);
    const f = p => Math.round(p.hp / m(p) * 10);
    if (jefe) {
      assert.equal(f(en[0]), 9);
      assert.equal(ev.filter(e => e.t === 'curacion' && e.de === n.uid).length, 2);
      assert.equal(Math.round(ev.find(e => e.t === 'curacion').cantidad), Math.round(m(en[0]) * .1));
    } else { assert.equal(f(n), 9); assert.equal(f(al), 5); assert.ok(ev.some(e => e.t === 'bonoVisible' && e.a === en[0].uid && /90% → 20%/.test(e.texto))); }
    assert.ok(en[1].muerto);
  }
});
