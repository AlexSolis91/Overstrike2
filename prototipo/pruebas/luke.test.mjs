// Luke Skywalker: formas al inicio de su turno (elegida o automática), Bloqueo ×2 con tope, Esquivar, Mega Provocación,
// inmunidad (Provocación: ST · Mega Provocación: AOE), extras de las formas de Proyección Astral y líder Una Nueva Esperanza.
import test from 'node:test';
import assert from 'node:assert/strict';
import { crearCombate, elegirIA, porId, azar, combate, estado, jugar } from './util.mjs';

const LUKE = ['luke-skywalker', 'shaka', 'satoru-gojo', 'kratos', 'batman'];
const RIVAL = ['anakin-skywalker', 'loki', 'goku', 'meliodas', 'wukong'];
const luke = c => c.personajes.find(p => p.id === 'luke-skywalker');

test('Bloqueo ×2 sin pasar del 50%', () => {
  const c = combate(LUKE, RIVAL);
  const l = luke(c);
  assert.ok(c.stats(l).block >= .30 - 1e-9 && c.stats(l).block <= .50 + 1e-9, `bloqueo ${c.stats(l).block}`);
  l.permanente.block = .40;
  assert.equal(c.stats(l).block, .50);
});

test('Al inicio de su turno pide forma; la elegida aplica sus buffs hasta el final de la ronda', () => {
  const c = combate(LUKE, RIVAL, { semilla: 5 });
  jugar(c, cc => cc.esperando?.id === luke(cc).uid);
  assert.deepEqual(c.esperando.formas, ['djemSo', 'soresu', 'ataru']);
  const l = luke(c);
  const r = c.actuar({ categoria: 'basico', objetivo: l.uid, forma: 'ataru' });
  assert.ok(r.eventos.some(e => e.t === 'bonoVisible' && e.texto === '🌀 Ataru'));
  assert.ok(!l.estados.some(e => e.id === 'bloodlust'));
});

test('Sin elegir (IA): forma automática; Esquivar, Mega Provocación, inmunidad y líder se activan; las partidas terminan', () => {
  const vistos = {};
  for (let g = 0; g < 25; g++) {
    const rnd = azar(g + 3);
    const c = crearCombate({ equipoJugador: LUKE.map(porId), equipoRival: RIVAL.map(porId), semilla: g + 11 });
    let r = c.iniciar(), q = 0;
    while (!r.fin && q++ < 4000) {
      r = c.actuar(elegirIA(c, rnd));
      for (const e of r.eventos || []) {
        if (e.t === 'bonoVisible' && /Djem So|Soresu|Ataru/.test(e.texto)) vistos.forma = (vistos.forma || 0) + 1;
        if (e.t === 'esquiva' && e.golpe) vistos.esquiva = (vistos.esquiva || 0) + 1;
        if (e.t === 'inmune' && e.a === luke(c).uid) vistos.inmune = (vistos.inmune || 0) + 1;
        if (e.t === 'bonoVisible' && e.texto === '+5% HP máx.') vistos.lider = (vistos.lider || 0) + 1;
      }
    }
    assert.ok(r.fin, `partida ${g} termina`);
  }
  for (const k of ['forma', 'esquiva', 'inmune', 'lider']) assert.ok(vistos[k] > 0, `${k}: ${JSON.stringify(vistos)}`);
});

test('Mega Provocación: los ataques de área enemigos solo alcanzan a Luke', () => {
  let probados = 0;
  for (let g = 0; g < 40; g++) {
    const rnd = azar(g + 3);
    const c = crearCombate({ equipoJugador: LUKE.map(porId), equipoRival: RIVAL.map(porId), semilla: g + 11 });
    let r = c.iniciar(), q = 0;
    const l = luke(c);
    while (!r.fin && q++ < 4000) {
      const actor = c.personajes.find(p => p.uid === c.esperando.id);
      const conMega = !l.muerto && l.estados.some(e => e.id === 'megaTaunt') && actor.lado === 'rival';
      r = c.actuar(elegirIA(c, rnd));
      if (!conMega) continue;
      const m = (r.eventos || []).find(e => e.t === 'movimiento' && e.id === actor.uid);
      const def = m && actor.movimientos.find(x => x.categoria === m.categoria);
      if (def?.objetivo === 'todosEnemigos') { assert.deepEqual(m.objetivos, [l.uid], `${actor.nombre}: ${def.nombre}`); probados++; }
    }
  }
  assert.ok(probados > 0, 'algún ataque de área contra Mega Provocación');
});

test('Elegir forma la aplica en el acto (sigue esperando su movimiento) y repetir con la forma en la decisión da lo mismo', () => {
  const ESPERADO = { djemSo: ['bloodlust', 'frenzy'], soresu: ['fortaleza', 'shield'], ataru: ['haste', 'esquivar'] };
  for (const [forma, ids] of Object.entries(ESPERADO)) {
    const partida = (alElegir) => {
      const c = combate(LUKE, RIVAL, { semilla: 9 });
      const rnd = azar(4);
      let r = { esperando: c.esperando }, q = 0, decisiones = 0;
      while (!r.fin && q++ < 3000) {
        const l = luke(c);
        if (c.esperando.formas) {
          if (alElegir) {
            r = c.elegirForma(forma);
            if (!l.estados.some(e => e.id === 'blockBuffs')) for (const id of ids) assert.ok(l.estados.some(e => e.id === id), `${forma}: falta ${id}`);
            assert.equal(c.esperando.id, l.uid); assert.ok(!c.esperando.formas);
            r = c.actuar(elegirIA(c, rnd));
          } else r = c.actuar({ ...elegirIA(c, rnd), forma });
        } else r = c.actuar(elegirIA(c, rnd));
        if (++decisiones > 60) break;
      }
      return c.personajes.map(p => `${p.uid}:${Math.round(p.hp)}:${p.estados.map(e => e.id).sort()}`).join('|');
    };
    assert.equal(partida(true), partida(false), forma);
  }
});

test('La forma elegida dura una ronda completa (aunque Luke actúe último) y la siguiente la reemplaza', () => {
  for (let semilla = 1; semilla <= 12; semilla++) {
    const c = combate(LUKE, RIVAL, { semilla });
    jugar(c, cc => cc.esperando?.id === luke(cc).uid);
    const l = luke(c);
    c.elegirForma('ataru');
    let r = c.actuar({ categoria: 'basico', objetivo: l.uid });
    const rnd = azar(semilla);
    let rondas = 0, q = 0;
    while (!r.fin && q++ < 200 && !l.muerto) {
      if (c.esperando?.id === l.uid) break;        // su siguiente turno: aún debe tener Ataru
      r = c.actuar(elegirIA(c, rnd));
      if ((r.eventos || []).some(e => e.t === 'ronda')) rondas++;
      if (c.esperando?.id !== l.uid && !l.muerto && rondas <= 1 && !l.estados.some(e => e.id === 'stun' || e.id === 'freeze'))
        assert.ok(estado(l, 'esquivar') || l.estados.some(e => e.id === 'haste'), `semilla ${semilla}: perdió Ataru antes de su siguiente turno`);
    }
    if (r.fin || l.muerto || c.esperando?.id !== l.uid) continue;
    c.elegirForma('soresu');
    assert.ok(!estado(l, 'esquivar'), 'la forma nueva reemplaza a la anterior');
    assert.ok(estado(l, 'fortaleza'));
  }
});

// ---- Proyección Astral (2026-12-09)
const aguantar = c => { for (const p of c.personajes) { p.base = { ...p.base, hp: 1e6 }; p.hp = 1e6; p.lider = null; p.extra = { ...p.extra, evasion: -1, block: -9, res: -9 }; } };
const danoA = (ev, l) => ev.filter(e => (e.t === 'golpe' || e.t === 'danoEfecto') && e.a === l.uid).reduce((s, e) => s + (e.dano || 0), 0);

test('Provocación: inmune a golpes y debuffs ST; no a MH ni AOE. Mega Provocación: inmune a AOE', () => {
  const ST = { objetivo: 'enemigo', pct: 1, efectos: [{ accion: { tipo: 'efecto', id: 'weaken', dur: 2, irresistible: true } }] };
  const MH = { objetivo: 'enemigo', pct: .5, golpes: 3, efectos: [] };
  const AOE = { objetivo: 'todosEnemigos', pct: 1, efectos: [{ accion: { tipo: 'efecto', id: 'weaken', dur: 2, irresistible: true } }] };
  for (const [prov, mov, inmune] of [['taunt', ST, true], ['taunt', MH, false], ['taunt', AOE, false], ['megaTaunt', AOE, true], ['megaTaunt', ST, false]]) {
    const c = combate(LUKE, RIVAL, { semilla: 3 });
    aguantar(c);
    const l = luke(c);
    jugar(c, cc => cc.personajes.find(p => p.uid === cc.esperando?.id)?.lado === 'rival');
    const en = c.personajes.find(p => p.uid === c.esperando.id);
    for (const p of c.personajes) { p.hp = 1e6; p.estados = []; }
    l.estados.push({ id: prov, dur: 3 });
    en.movimientos = [{ categoria: 'basico', cd: 0, estilo: 'melee', color: 0, escala: 'dano', ...mov }];
    const ev = c.actuar({ categoria: 'basico', objetivo: l.uid }).eventos;
    assert.equal(danoA(ev, l) === 0, inmune, `${prov} vs ${mov.objetivo}/${mov.golpes || 1}`);
    if (mov.efectos.length) assert.equal(!l.estados.some(e => e.id === 'weaken'), inmune, `debuff ${prov}`);
  }
});

test('Los DoT que ya tenía sí le hacen daño con Provocación y Mega Provocación', () => {
  const c = combate(LUKE, RIVAL, { semilla: 3 });
  aguantar(c);
  const l = luke(c), rnd = azar(2);
  jugar(c, cc => cc.esperando?.id !== l.uid);
  for (const p of c.personajes) { p.hp = 1e6; p.estados = []; }
  l.estados.push({ id: 'taunt', dur: 5 }, { id: 'megaTaunt', dur: 5 }, { id: 'poison', valor: .05, dur: 5, fuente: c.personajes.find(p => p.lado === 'rival').uid });
  let dot = 0, q = 0;
  while (!dot && q++ < 40) {
    const r = c.actuar({ ...elegirIA(c, rnd), forma: c.esperando?.formas ? 'ataru' : undefined });
    dot = (r.eventos || []).filter(e => e.t === 'dot' && e.a === l.uid).reduce((s, e) => s + e.dano, 0);
    if (r.fin) break;
  }
  assert.ok(dot > 0, 'el veneno le hizo daño');
});

test('Proyección Astral: ~75% cada Provocación; formas con extras (Djem So ataca, Soresu ×2 Bloqueo, Ataru Anticipar)', () => {
  let prov = 0, mega = 0, n = 0;
  const vistos = { djemSo: 0, soresu: 0, ataru: 0 };
  for (let s = 1; s <= 120; s++) {
    const c = combate(LUKE, RIVAL, { semilla: s });
    aguantar(c);
    const l = luke(c);
    jugar(c, cc => cc.esperando?.id === l.uid);
    if (c.esperando?.formas) c.elegirForma('ataru');
    l.cds.over = 0;
    for (const p of c.personajes) { p.hp = 1e6; p.estados = p.estados.filter(e => e.id !== 'blockBuffs' && !['stun', 'freeze', 'silence', 'fear'].includes(e.id)); }
    const al = c.personajes.filter(p => p.lado === 'jugador' && p !== l);
    for (const p of al) p.extra = { ...p.extra, block: .1 };
    const blockAntes = Object.fromEntries(al.map(p => [p.uid, c.stats(p).block]));
    const ev = c.actuar({ categoria: 'over', objetivo: l.uid }).eventos;
    n++; if (estado(l, 'taunt')) prov++; if (estado(l, 'megaTaunt')) mega++;
    for (const p of al) {
      const f = ev.find(e => e.t === 'bonoVisible' && e.a === p.uid && /Djem So|Soresu|Ataru/.test(e.texto));
      if (!f) continue;
      if (/Soresu/.test(f.texto)) { assert.ok(p.estados.some(e => e.id === 'bloqueoDoble')); assert.ok(Math.abs(c.stats(p).block - Math.min(blockAntes[p.uid] * 2, .5)) < 1e-9, `${p.nombre} ${blockAntes[p.uid]} → ${c.stats(p).block}`); vistos.soresu++; }
      if (/Ataru/.test(f.texto)) { assert.ok(estado(p, 'anticipar'), 'Anticipar'); vistos.ataru++; }
      if (/Djem So/.test(f.texto) && ev.some(e => e.t === 'movimiento' && e.id === p.uid)) vistos.djemSo++;
    }
  }
  assert.ok(prov / n > .62 && prov / n < .88, `Provocación ${prov}/${n}`);
  assert.ok(mega / n > .62 && mega / n < .88, `Mega ${mega}/${n}`);
  for (const k of Object.keys(vistos)) assert.ok(vistos[k] > 0, `${k}: ${JSON.stringify(vistos)}`);
});
