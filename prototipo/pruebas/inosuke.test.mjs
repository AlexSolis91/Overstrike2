// Inosuke (2026-12-04): críticos al 50%, Embestida automática por cada Sangrado/Hemorragia enemigo, aturde a los que sangran,
// Especial con turno extra contra sangrantes y Over ×2/×4 con daño sobrante solo a quien sangra.
import test from 'node:test';
import assert from 'node:assert/strict';
import { combate, jugar, estado } from './util.mjs';

const ino = c => c.personajes.find(p => p.id === 'inosuke');
const listo = (c, p) => { if (c.esperando?.id !== p.uid) jugar(c, cc => cc.esperando?.id === p.uid); };
const aguante = p => { p.base = { ...p.base, hp: 1e6 }; p.hp = 1e6; p.lider = null; p.estados = []; p.extra = { ...p.extra, evasion: -1, block: -9, res: -9, critRate: -9 }; };

function partida(semilla = 3, rivales = ['aldebaran', 'kratos']) {
  const c = combate(['inosuke', 'batman'], rivales, { semilla });
  for (const p of c.personajes) { const pa = p.id === 'inosuke' ? p.pasiva : null; aguante(p); p.pasiva = pa; }
  const i = ino(c), en = c.personajes.filter(x => x.lado === 'rival'), al = c.personajes.find(x => x.id === 'batman');
  listo(c, i);
  for (const p of c.personajes) { p.hp = c.stats(p).hp; p.estados = []; }
  return { c, i, en, al };
}

test('Pasiva: cada Sangrado o Hemorragia a un enemigo lanza una Embestida (sin límite); a un aliado no; con Control no', () => {
  const { c, i, en, al } = partida();
  al.movimientos = [{ categoria: 'basico', nombre: 'S', objetivo: 'todosEnemigos', pct: .001, escala: 'dano', cd: 0, estilo: 'melee', color: 0,
    efectos: [{ accion: { tipo: 'efecto', id: 'bleed', irresistible: true } }, { accion: { tipo: 'efecto', id: 'bleed', irresistible: true } }] }];
  listo(c, al);
  const ev = c.actuar({ categoria: 'basico' }).eventos;
  const n = ev.filter(e => e.t === 'efecto' && ['bleed', 'hemo'].includes(e.id) && en.some(x => x.uid === e.a)).length;
  const emb = ev.filter(e => e.t === 'movimiento' && e.id === i.uid && e.categoria === 'basico').length;
  assert.ok(n >= 3, `${n} ${emb} ${ev.map(e => e.t).join(',')}`);
  assert.equal(emb, n);
  listo(c, al);
  i.estados.push({ id: 'stun', turnos: 1 });
  const ev2 = c.actuar({ categoria: 'basico' }).eventos;
  assert.ok(!ev2.some(e => e.t === 'movimiento' && e.id === i.uid));
});

test('Críticos: recibe la mitad del daño', () => {
  const dano = conPasiva => {
    const { c, i, en } = partida();
    if (!conPasiva) i.pasiva = null;
    en[1].movimientos = [{ categoria: 'basico', nombre: 'X', objetivo: 'enemigo', pct: 1, escala: 'dano', cd: 0, estilo: 'melee', color: 0, critExtra: 99, efectos: [] }];
    listo(c, en[1]);
    return c.actuar({ categoria: 'basico', objetivo: i.uid }).eventos.find(e => e.t === 'golpe' && e.a === i.uid).dano;
  };
  assert.ok(Math.abs(dano(true) / dano(false) - .5) < 1e-9);
});

test('Embestida: aturde solo a quien sangra (~40%); el crítico suma 2 de cooldown al Especial u Over', () => {
  let at = 0, sinSangre = 0;
  for (let s = 1; s <= 100; s++) {
    const { c, i, en } = partida(s); i.pasiva = null;
    if (s % 2) en[0].estados.push({ id: 'bleed', valor: 1e-6 });
    c.actuar({ categoria: 'basico', objetivo: en[0].uid });
    if (estado(en[0], 'stun')) { if (s % 2) at++; else sinSangre++; }
  }
  assert.equal(sinSangre, 0);
  assert.ok(at > 10 && at < 32, String(at));
  const { c, i, en } = partida(); i.pasiva = null; i.extra.critRate = 9;
  en[0].cds = { basico: 0, especial: 0, over: 0 };
  c.actuar({ categoria: 'basico', objetivo: en[0].uid });
  assert.equal(en[0].cds.especial + en[0].cds.over, 2);
});

test('Perforar y Extraer: disipa, Bloquear Buffs y Miedo; turno extra solo si sangraba', () => {
  for (const sangra of [false, true]) {
    const { c, i, en } = partida(); i.pasiva = null; i.cds.especial = 0;
    en[0].estados.push({ id: 'haste', dur: 2 }, { id: 'dmgUp', valor: .5, dur: 2 });
    if (sangra) en[0].estados.push({ id: 'hemo', valor: 1e-6 });
    const ev = c.actuar({ categoria: 'especial', objetivo: en[0].uid }).eventos;
    assert.ok(!estado(en[0], 'haste') && !estado(en[0], 'dmgUp') && estado(en[0], 'blockBuffs') && estado(en[0], 'fear'));
    assert.equal(ev.some(e => e.t === 'turnoExtraGanado' && e.id === i.uid), sangra);
  }
});

test('Corte Ondulante Divino: ×2 con Sangrado, ×4 con Hemorragia; sobrante solo a quien sangra', () => {
  const golpe = id => {
    const { c, i, en } = partida(); i.pasiva = null; i.cds.over = 0;
    if (id) en[0].estados.push({ id, valor: 1e-9 });
    return c.actuar({ categoria: 'over', objetivo: en[0].uid }).eventos.find(e => e.t === 'golpe' && e.a === en[0].uid).dano;
  };
  const b = golpe(null);
  assert.ok(Math.abs(golpe('bleed') / b - 2) < .02 && Math.abs(golpe('hemo') / b - 4) < .02);
  for (const otroSangra of [false, true]) {
    const { c, i, en } = partida(3, ['aldebaran', 'kratos', 'thor']); i.pasiva = null; i.cds.over = 0;
    en[0].hp = 1; if (otroSangra) en[2].estados.push({ id: 'bleed', valor: 1e-9 });
    const ev = c.actuar({ categoria: 'over', objetivo: en[0].uid }).eventos;
    const extra = ev.filter(e => e.t === 'danoEfecto' && e.de === i.uid);
    assert.equal(extra.length, otroSangra ? 1 : 0);
    if (otroSangra) assert.equal(extra[0].a, en[2].uid);
  }
});
