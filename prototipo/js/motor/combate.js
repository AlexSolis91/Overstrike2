// MOTOR DE COMBATE UNIVERSAL de Overstrike 2.
// - No sabe nada de la pantalla: aplica reglas y produce una lista de EVENTOS que la interfaz anima.
// - Ningún personaje tiene código propio: sus fichas solo combinan piezas (acciones, gatillos, condiciones, efectos).
// - Todo el azar pasa por un generador con semilla (misma semilla + mismas decisiones = misma partida).

import { BASE_COMUN, TOPES, ESCALADO, CD_INICIAL, LIMITE_RONDAS, CONTROL, DOT, BUFFS, DEBUFFS, PUNTERIA, probAplicar, bonoEstrellas, PROF_REACCION } from './reglas.js';
import { EFECTOS, esDe } from './efectos.js';
import { crearRng } from './rng.js';
import { INVOCACIONES, TABLAS_INVOCACION } from '../datos/invocaciones.js';

const CATEGORIAS = ['basico', 'especial', 'over'];
const NOMBRE_CAT = { basico: 'Básico', especial: 'Especial', over: 'Over' };
const NOMBRE_STAT = { hpPct: 'HP máx.', dmgPct: 'Daño', critDmg: 'Daño Crítico', critRate: 'Prob. Crítico', armor: 'Armadura', res: 'Resistencia', acc: 'Puntería', pen: 'Penetración de escudo' };
const clonar = o => JSON.parse(JSON.stringify(o));

// rival (opcional, p. ej. Campaña): { poder: ×HP y ×Daño, spdPct, spdPlano: [+Velocidad base por posición], sinReliquias, sinLider, jefe: { hpExtra, umbral, dmgPct, spdPct }, hpRefJefe }
// invertido (Arena en vivo): crea primero el equipo rival. El segundo jugador ve su equipo como "jugador" pero el motor queda en
// el mismo orden que en la pantalla del primero (misma semilla + mismas decisiones = misma partida en las dos pantallas).
export function crearCombate({ equipoJugador, equipoRival, semilla = Date.now(), rival: opcionesRival = {}, invertido = false }) {
  const rng = crearRng(semilla);
  const P = [];
  const S = { ronda: 0, rondaBase: 0, actuaron: new Set(), orden: [], actual: null, esperando: null, fin: null,
    anticipan: [], cola: [], reanudar: null };   // turnos especiales: Anticipar y turnos regalados (ver seguirTras)
  let EV = [];
  // Reacciones: lo que una pasiva hace en respuesta a la acción de otro (p. ej. Sub-Zero lanza Ice Blast cuando le rompen
  // el hielo a un enemigo) espera a que termine el movimiento en curso, para no mezclarse con él.
  const reacciones = [];
  let profundidad = 0;
  function procesarReacciones() {
    if (profundidad) return;
    while (reacciones.length) reacciones.shift()();
  }

  // ================================================================ personajes
  function crearPersonaje(def, lado, pos) {
    const p = clonar(def);
    Object.assign(p, {
      uid: `${lado}-${pos}`, lado, pos, esLider: pos === 0 && !!def.lider,
      estados: [], muerto: false, cds: {}, bonos: {}, desempate: rng(),
      inmune: false, recienLiberado: false,
      permanente: {},        // bonos permanentes e invisibles (p. ej. Armadura de un líder); no se disipan
      usosPasiva: 0,         // activaciones de la pasiva en la ronda actual (para "máximo X por ronda")
      est: { dano: 0, escudo: 0, curacion: 0, recibido: 0, elim: 0 },   // estadísticas de la partida (pantalla de resultados)
      ultimoDanoDe: null,    // quién le hizo daño por última vez (para acreditar la eliminación)
    });
    for (const m of p.movimientos) {                     // conEquipo: el movimiento cambia si lleva cierto equipo (p. ej. 2 Espadas)
      if (m.conEquipo && tieneEquipo(p, m.conEquipo.equipo)) { Object.assign(m, m.conEquipo.cambios); m.equipoActivo = true; }
      p.cds[m.categoria] = cdDe(p, m.cdInicial ?? CD_INICIAL[m.categoria] ?? 0);   // cdInicial: con qué cooldown empieza (p. ej. Explosión de Galaxias: 6)
    }
    // efectosPermanentes: la pasiva da ese efecto toda la partida (sin duración, no se disipa ni se roba)
    for (const id of def.pasiva?.efectosPermanentes || []) p.estados.push({ id, permanente: true });
    const cl = def.pasiva?.clones;                       // clones: empieza con N (p. ej. Clones de Cuervo de Itachi)
    if (cl?.iniciales) p.estados.push({ id: cl.efecto, valor: cl.iniciales });
    if (def.pasiva?.sello) { p.sellado = true; p.estados.push({ id: 'sello', permanente: true }); }   // sello: un movimiento bloqueado hasta romperlo
    // Escudo (estilo Raid): es el buff 'shield' y su cantidad vive en el buff (valor). p.escudo lo lee y lo escribe:
    // al gastarse (≤ 0) el buff desaparece; al expirar, disiparse o robarse, el escudo se va con él.
    Object.defineProperty(p, 'escudo', {
      get() { return get(this, 'shield')?.valor || 0; },
      set(v) { const e = get(this, 'shield'); if (v <= .5) { if (e) quitar(this, e); } else if (e) e.valor = v; else this.estados.push({ id: 'shield', valor: v, dur: 1 }); },
      enumerable: true, configurable: true,
    });
    p.hp = stats(p).hp;
    return p;
  }

  // Equipo: cuenta las reliquias equipadas (espacios no bloqueados) por tipo (Espada, Lanza…) o categoría (Arma, Accesorio…)
  function tieneEquipo(p, { tipo, categoria, min = 1 }) {
    const n = (p.slots || []).filter(sl => !sl.locked && sl.relic                     // sl.relic: copia de la reliquia (catálogo + valores)
      && (!tipo || sl.relic.type === tipo) && (!categoria || sl.relic.category === categoria)).length;
    return n >= min;
  }

  // Pasivas de reliquia (pieza universal): las reliquias equipadas con "motor" (p. ej. Shadowmourne)
  //   critDmgAoe: +X Daño Crítico en los golpes de movimientos a todos los enemigos
  //   contador: { efecto, al: ['aoe','multigolpe'], max, bono }: +1 por movimiento de ese tipo; bono por cada uno (toda la batalla)
  //   cooldownPct: multiplica los cooldowns de sus movimientos (redondeo hacia arriba), incluida la espera inicial del Over
  //   revivir: { hp }: al ser eliminado, revive al FINAL de la ronda siguiente con ese % de HP (una vez por batalla;
  //     si otro efecto lo revive antes, el anillo no se gasta y la cuenta vuelve a empezar en su siguiente muerte)
  //   inmuneA: [ids]: esos efectos no se le pueden aplicar (aviso "Inmune"), incluidas sus versiones Mega
  //   recuperaGolpes: X: al final de cada ronda se cura X veces el HP que perdió por golpes en esa ronda (es curación)
  //   bono: { stat: v }: bono fijo de estadística (p. ej. hpPct: .5 = +50% HP máx.)
  //   crece: { stat, valor, max }: al final de cada ronda (vivo) suma "valor" a esa estadística hasta "max"; se conserva si revive.
  //     Si es hpPct, también gana la vida que sube su máximo. No se muestra contador.
  //   convertir: { hp, rondas, maxBatalla }: si un ATAQUE suyo elimina enemigos, revive a uno de ellos al azar como su aliado
  //     (hp %, sin líder ni efectos) durante N rondas, una vez por ronda y hasta maxBatalla. Al terminar vuelve a morir del
  //     lado enemigo y ya no puede revivir. Si cae antes, queda muerto para siempre. Marca visible "Esclavo de la Runa".
  //   multiGolpe: [[prob, mult], ...]: en cada golpe, UNA tirada excluyente (p. ej. 15% ×3, 50% ×2); se multiplica con el crítico
  const pasivasDeReliquia = p => (p.slots || []).filter(sl => !sl.locked && sl.relic?.motor).map(sl => sl.relic.motor);
  const cdDe = (p, cd) => {                              // cooldown real de un movimiento (reliquias que lo reducen)
    for (const m of pasivasDeReliquia(p)) if (m.cooldownPct != null) cd = Math.ceil(cd * m.cooldownPct);
    return cd;
  };

  // capas: qué sumar ({} = solo la base de su forma). Sin capas = todo. Sirve para el desglose del panel.
  const TODAS = { estrellas: true, reliquias: true, buffs: true, debuffs: true, lider: true, permanente: true };
  function stats(p, capas = TODAS) {
    const b = p.base;
    const flat = { hp: 0, dmg: 0, spd: 0 }, pct = { hp: 0, dmg: 0, spd: 0 };
    const sec = { ...BASE_COMUN };
    for (const [k, v] of Object.entries(p.extra || {})) sec[k] = (sec[k] || 0) + v;
    if (capas.reliquias) for (const sl of p.slots || []) {
      const r = sl.relic;
      if (!r || sl.locked) continue;
      flat[r.flat[0]] += r.flat[1];
      for (const [k, v] of r.rolls) {
        if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else sec[k] += v;
      }
    }
    if (capas.estrellas && p.estrellas) {                            // estrellas de la cuenta: solo HP/Daño/Velocidad (+3% normal, +5% morada)
      const b = bonoEstrellas(p.estrellas);
      pct.hp += b; pct.dmg += b; pct.spd += b;
    }
    if (capas.reliquias) for (const m of pasivasDeReliquia(p)) {      // reliquia: bono fijo y lo que ha crecido
      for (const [k, v] of Object.entries({ ...m.bono }).concat(m.crece ? [[m.crece.stat, p.creceRel?.[m.crece.stat] || 0]] : [])) {
        if (k in flat) flat[k] += v; else if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else sec[k] = (sec[k] || 0) + v;
      }
    }
    if (capas.reliquias) for (const m of pasivasDeReliquia(p)) {      // contador de reliquia: bono por cada carga
      const n = m.contador && get(p, m.contador.efecto)?.valor;
      if (n) for (const [k, v] of Object.entries(m.contador.bono)) {
        if (k in flat) flat[k] += v * n; else if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v * n; else sec[k] = (sec[k] || 0) + v * n;
      }
    }
    for (const e of p.estados) {
      if (!capas[EFECTOS[e.id]?.tipo === 'debuff' ? 'debuffs' : 'buffs']) continue;
      const bv = EFECTOS[e.id]?.bonoPorValor;          // efecto con bono por cada carga que lleva (p. ej. Soresu: +5% Armadura y +2% Bloqueo por carga)
      if (bv) for (const [k, v] of Object.entries(bv)) { if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v * (e.valor || 0); else sec[k] = (sec[k] || 0) + v * (e.valor || 0); }
      if (e.id === 'dmgUp') pct.dmg += e.valor;
      if (e.id === 'protect') sec.res += BUFFS.proteccion;
      if (e.id === 'fortaleza') sec.armor = (sec.armor || 0) + BUFFS.fortaleza;
      if (e.id === 'frenzy') sec.critRate += BUFFS.frenesi;
      if (e.id === 'haste') pct.spd += BUFFS.celeridad;
      if (e.id === 'bloodlust') sec.critDmg += BUFFS.letalidad;
      if (e.id === 'keen') sec.acc += BUFFS.agudeza;
      if (e.id === 'pierce') sec.pen += BUFFS.perforacion;
      if (e.id === 'blind') sec.acc -= DEBUFFS.ceguera;
      if (e.id === 'agotar') pct.dmg -= DEBUFFS.agotar;
      if (e.id === 'wear') sec.armor -= e.valor;
      if (e.id === 'freeze') pct.spd -= CONTROL.congelacionVel * (e.mega ? 2 : 1);
    }
    if (capas.lider) for (const x of P) {                // pasiva "bonoPorAliadosQueAplican": bono a todo su equipo según cuántos aliados aplican X (mientras viva)
      const bp = x.pasiva?.bonoPorAliadosQueAplican;
      if (!bp || x.lado !== p.lado || x.muerto || !x.aliadosQueAplican) continue;
      const n = Math.min(x.aliadosQueAplican, bp.max ?? 4);
      for (const [k, v] of Object.entries(bp.bono)) { if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v * n; else sec[k] = (sec[k] || 0) + v * n; }
    }
    if (capas.buffs) for (const x of P) {                // zona: bono a todo el equipo de quien la levantó (p. ej. Ramesseum Tentyris)
      if (x.lado !== p.lado || x.muerto) continue;
      const z = get(x, 'zona');
      for (const [k, v] of Object.entries(z?.zona?.bono || {})) { if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else sec[k] = (sec[k] || 0) + v; }
    }
    let todo = 1;                                   // bono "todoPct": +X% a TODAS sus estadísticas (p. ej. Camino Jedi de Yoda)
    if (capas.buffs) for (const e of p.estados) if (e.bono) {      // marca con bono de estadísticas (p. ej. Sello Maldito)
      for (const [k, v] of Object.entries(e.bono)) { if (k === 'todoPct') todo *= 1 + v; else if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else sec[k] = (sec[k] || 0) + v; }
    }
    sec.armor = Math.max(0, sec.armor);   // la Armadura nunca baja de 0% (la Puntería sí puede quedar negativa, p. ej. con Ceguera)
    if (capas.lider) for (const l of lideresDe(p)) {          // líder "bonoPorEfecto": +valor a una estadística por cada enemigo con ese efecto
      const b = l.lider?.bonoPorEfecto;
      if (b) sec[b.stat] = (sec[b.stat] || 0) + b.valor * enemigosDe(p).filter(x => get(x, b.efecto)).length;
      if (l.lider?.bonoDano) pct.dmg += l.lider.bonoDano;                                  // líder "bonoDano": +X% de Daño fijo
      for (const [k, v] of Object.entries(l.lider?.bonoStat || {})) {   // líder "bonoStat": p. ej. +15% Armadura o hpPct: +15% HP máx.
        if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else sec[k] = (sec[k] || 0) + v;
      }
      const ac = l.lider?.acumulaPorDoT;                                                   // líder "acumulaPorDoT": lo ganado hasta ahora
      if (ac && l.acumLider) sec[ac.stat] = (sec[ac.stat] || 0) + l.acumLider;
    }
    const bpe = p.pasiva?.bonoPorEfecto;                 // pasiva "bonoPorEfecto": como el líder, pero solo para él (p. ej. Mundo Transparente de Yorichi)
    if (capas.buffs && bpe) sec[bpe.stat] = (sec[bpe.stat] || 0) + bpe.valor * enemigosDe(p).filter(x => get(x, bpe.efecto)).length;
    if (capas.permanente) for (const [k, v] of Object.entries(p.campana || {})) {     // poder del rival en modos como Campaña (y la furia del Jefe)
      if (k in flat) flat[k] += v; else if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else sec[k] = (sec[k] || 0) + v;
    }
    if (capas.permanente) for (const [k, v] of Object.entries(p.permanente || {})) {   // hp/dmg/spd sin Pct = puntos fijos (p. ej. ganarHpMax de Darkseid)
      if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else if (k in flat) flat[k] += v; else sec[k] = (sec[k] || 0) + v;
    }
    if (capas.buffs) for (const [k, v] of Object.entries(p.bonoRonda || {})) {      // bonos hasta el final de la ronda (acción "bonoRonda"; se borran al iniciar la siguiente)
      if (k.endsWith('Pct')) pct[k.slice(0, -3)] += v; else if (k in flat) flat[k] += v; else sec[k] = (sec[k] || 0) + v;
    }
    const php = p.pasiva?.porHpPerdido;                  // pasiva: +estadísticas por cada tramo completo de HP que le falta (p. ej. Capitán América)
    if (capas.buffs && php && p.hp != null) {
      const tramos = Math.floor(Math.max(0, 1 - p.hp / ((b.hp + flat.hp) * (1 + pct.hp) * todo)) / php.cada + 1e-9);
      for (const [k, v] of Object.entries(php.bono)) sec[k] = (sec[k] || 0) + v * tramos;
    }
    if (todo !== 1) for (const k of Object.keys(sec)) sec[k] *= todo;
    // pasiva: multiplica su Bloqueo total (nunca pasa del tope; p. ej. Luke ×2) · marca "bloqueoDoble": ×2 mientras dure (p. ej. Soresu de Proyección Astral)
    const mb = (p.pasiva?.multiplicaBloqueo || 1) * (p.estados?.some(e => e.id === 'bloqueoDoble') ? 2 : 1);
    if (mb !== 1 && capas.buffs) sec.block = Math.min((sec.block || 0) * mb, TOPES.block);
    return {
      hp: (b.hp + flat.hp) * (1 + pct.hp) * todo,
      dmg: (b.dmg + flat.dmg) * (1 + pct.dmg) * todo,
      spd: (b.spd + flat.spd) * (1 + pct.spd) * todo,
      ...sec,
    };
  }
  const maxHp = p => stats(p).hp;
  // HP sobre el que se calcula el daño por % de HP máx. (Bombas, DoT, Robar HP, "X% del HP máx."). Normalmente es el HP máx.;
  // los jefes de la Horda tienen un HP de referencia más bajo (opción rival hpRefJefe) para que ese daño no los borre.
  const hpPorcentual = p => p.hpRef ? Math.min(p.hpRef, maxHp(p)) : maxHp(p);
  // Fracción de HP (el Jefe de Raid usa su barra compartida)
  const fraccionHp = (p, hp = p.hp) => hp / (p.barra?.total || maxHp(p));
  // Desglose para el panel: cuánto suma o resta cada origen (se agregan por capas, en este orden)
  function desglose(p) {
    const orden = ['estrellas', 'reliquias', 'buffs', 'debuffs', 'lider', 'permanente'], capas = {}, out = {};
    let antes = stats(p, capas);
    const base = antes;
    for (const c of orden) {
      capas[c] = true;
      const ahora = stats(p, capas);
      out[c] = Object.fromEntries(Object.keys(ahora).map(k => [k, ahora[k] - antes[k]]));
      antes = ahora;
    }
    return { base, ...out };
  }
  const get = (p, id) => p.estados.find(e => e.id === id);
  const todos = (p, id) => p.estados.filter(e => e.id === id);
  // Bombas: máximo a la vez por portador (los jefes aguantan más) y, dentro de un mismo movimiento, a cada portador solo le pueden
  // estallar tantas Bombas como ese máximo (S.detonaciones solo existe durante un movimiento; la cuenta regresiva no se limita)
  const maxBombasDe = p => (p.jefe || p.barra) ? DOT.maxBombasJefe : DOT.maxBombas;
  const cupoDetonacion = p => S.detonaciones ? Math.max(0, maxBombasDe(p) - (S.detonaciones.get(p) || 0)) : Infinity;
  const vivos = lado => P.filter(p => p.lado === lado && !p.muerto);
  const enemigosDe = p => vivos(p.lado === 'jugador' ? 'rival' : 'jugador');
  const aliadosDe = p => vivos(p.lado);
  const lideresDe = p => P.filter(x => x.lado === p.lado && x.esLider && !x.muerto);
  const quitar = (p, e) => { p.estados = p.estados.filter(x => x !== e); };

  // ================================================================ vista (lo que la interfaz necesita)
  function vistaEstados(p) {
    const out = [];
    const grupo = (id, extra) => ({ id, icono: EFECTOS[id].icono, imagen: EFECTOS[id].imagen, color: EFECTOS[id].color, tipo: EFECTOS[id].tipo, tags: EFECTOS[id].tags, ...extra });
    const pctTxt = v => `${Math.round(v * 1000) / 10}%`;
    for (const e of p.estados) {
      if (e.id === 'poison' || e.id === 'bomb' || e.id === 'summon') continue;
      const def = EFECTOS[e.id];
      const nombre = e.mega ? def.mega : def.nombre;
      let texto = '', n = '';
      switch (e.id) {
        case 'burn': texto = `${pctTxt(e.valor)} HP máx. al inicio del turno · ${e.dur} ronda(s)${e.inextinguible ? ' · Amaterasu: no se puede limpiar' : ''}`; n = e.dur; break;
        case 'bleed': texto = `${pctTxt(e.valor)} HP máx. por golpe recibido · hasta limpiarlo`; break;
        case 'hemo': texto = `${pctTxt(e.valor)} por golpe y por movimiento · +1 por golpe`; n = Math.round(e.valor * 100); break;
        case 'stun': case 'possess':
          texto = e.id === 'possess' ? `Ataca a sus aliados · ${e.turnos} turno(s)` : `Pierde ${e.turnos} turno(s)`;
          n = e.turnos; break;
        case 'freeze':
          texto = `${e.capas ? `${e.capas} capa(s) de hielo: pierde su turno si no las rompen (cada golpe rompe 1, +${Math.round(CONTROL.quiebreCongelacion * 100)}% daño)` : e.sinHielo ? 'Sin hielo (inmune al Control): no pierde el turno' : 'Hielo roto: puede actuar'} · −${Math.round(CONTROL.congelacionVel * (e.mega ? 200 : 100))}% Velocidad · ${e.dur} ronda(s)`;
          n = e.capas || e.dur; break;
        case 'silence': texto = `No puede usar su ${NOMBRE_CAT[e.categoria]} · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'blind': texto = `−${Math.round(DEBUFFS.ceguera * 100)}% Puntería · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'wear': texto = `−${Math.round(e.valor * 100)}% Armadura · +${Math.round(DEBUFFS.desgaste * 100)}% por golpe recibido (máx. ${Math.round(DEBUFFS.desgasteMax * 100)}%) · hasta limpiarlo`; n = Math.round(e.valor * 100); break;
        case 'plague': texto = `No puede recibir curaciones · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'blackPlague': texto = `No puede recibir curaciones · pierde ${Math.round(DEBUFFS.pesteNegra * 100)}% del HP máx. al final de su turno · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'confuse': texto = `50% de cambiar de objetivo · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'fear': texto = `Solo puede usar su Básico · −25% de daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'dmgUp': texto = `+${Math.round(e.valor * 100)}% Daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'taunt': texto = `Los enemigos deben atacarlo con sus movimientos de un objetivo · ${e.permanente ? 'permanente' : `${e.dur} ronda(s)`}`; n = e.permanente ? '∞' : e.dur; break;
        case 'frostAura': texto = `−${Math.round(BUFFS.auraGelida * 100)}% daño de golpes · ${Math.round(PUNTERIA.auraGelida * 100)}% de Congelar a quien lo golpee · ${e.permanente ? 'permanente' : `${e.dur} ronda(s)`}`; n = e.permanente ? '∞' : e.dur; break;
        case 'mirror': texto = `Devuelve el ${Math.round(BUFFS.espejismo * 100)}% del daño de cada golpe recibido, incluido el absorbido por su Escudo · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'aguja': texto = `${e.valor} aguja(s): pierde ${Math.round(e.valor * DEBUFFS.agujaTurno * 1000) / 10}% del HP máx. al inicio de su turno y recibe +${Math.round(e.valor * DEBUFFS.aguja * 100)}% de daño de Veneno y Sangrado`; n = e.valor; break;
        case 'blockBuffs': texto = `No puede recibir buffs nuevos · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'selloMaldito': texto = `Sello de ${porUid(e.fuente)?.nombre || 'Orochimaru'}: ${Object.entries(e.bono || {}).map(([k, v]) => `+${Math.round(v * 100)}% ${{ dmgPct: 'Daño', hpPct: 'HP máx.', spdPct: 'Velocidad' }[k] || k}`).join(', ')}`; break;
        case 'edoTensei': texto = `Reanimado por ${porUid(e.fuente)?.nombre || 'Orochimaru'}: no puede morir mientras ${porUid(e.fuente)?.nombre || 'Orochimaru'} viva · sus golpes pueden envenenar`; break;
        case 'cargaElectrica': texto = `${e.valor} carga(s) de ${porUid(e.fuente)?.nombre || 'Baran'}: al completar sus cargas, Sobrecarga (Aturdido)`; n = e.valor; break;
        case 'destruccion': texto = `${e.valor} de Destrucción (máx. 10): +${e.valor * 3}% de daño · el Aliento de la Destrucción las consume`; n = e.valor; break;
        case 'esclavoRuna': texto = `Lucha para ${porUid(e.fuente)?.nombre || 'Frostmourne'} hasta el final de la ronda ${p.convertido?.hasta ?? ''} · luego vuelve a morir`; n = p.convertido ? Math.max(0, p.convertido.hasta - S.ronda + 1) : ''; break;
        case 'escarchaSillad': texto = `Bendición de ${porUid(e.fuente)?.nombre || 'Sillad'}: ${Object.entries(e.bono || {}).map(([k, v]) => `+${Math.round(v * 100)}% ${{ dmgPct: 'Daño', hpPct: 'HP máx.', spdPct: 'Velocidad' }[k] || k}`).join(', ')}`; break;
        case 'emblemaFairyTail': texto = `Compañero de ${porUid(e.fuente)?.nombre || 'Natsu'}: ${Object.entries(e.bono || {}).map(([k, v]) => `+${Math.round(v * 100)}% ${{ dmgPct: 'Daño', hpPct: 'HP máx.', spdPct: 'Velocidad' }[k] || k}`).join(', ')}`; break;
        case 'llamaNatsu': texto = `${e.valor} Llama(s) del Dragón (máx. 5): +${e.valor * 5}% de daño · su Over las consume`; n = e.valor; break;
        case 'esperanzaTrunks': texto = `${e.valor} de Esperanza (máx. 5): con 5 se transforma en Super Saiyajin`; n = e.valor; break;
        case 'potencialGohan': texto = `${e.valor} de Potencial (máx. 3): con 3 despierta como Gohan Bestia`; n = e.valor; break;
        case 'theOne': { const bc = p.pasiva?.bonoPorCarga; texto = `${e.valor} de The One (máx. 12)${bc ? `: +${Math.round(e.valor * bc.pct * 100)}% HP máx.` : ''}${e.valor >= 12 ? ' · ¡THE ONE!' : ''}`; n = e.valor; break; }
        case 'marcaDemonio': texto = `Acumula el daño que recibe: ${Math.round(e.valor || 0)} · se libera al volver a usar Contra Venganza`; n = Math.round(e.valor || 0); break;
        case 'soresu': texto = `${e.valor} de Soresu (máx. 10): +${e.valor * 5}% Armadura y +${e.valor * 2}% Bloqueo`; n = e.valor; break;
        case 'heroeCaido': texto = `${e.valor} de Héroe Caído: +${e.valor}% Daño, Velocidad, Prob. y Daño Crítico y Penetración${p.forma ? '' : e.valor < 30 ? ` · con 30 se convierte en Lord Vader` : ''}`; n = e.valor; break;
        case 'cubosDios': texto = `${e.valor} Cubos de Dios (máx. 5): su Over los consume (+35% de daño cada uno)`; n = e.valor; break;
        case 'despertarGarou': texto = `${e.valor} de Despertar (máx. 5): con 5 despierta como Garou Cósmico`; n = e.valor; break;
        case 'iraBroly': texto = `${e.valor} de Ira (máx. 5): con 5 despierta al Super Saiyajin Legendario`; n = e.valor; break;
        case 'almasShadowmourne': texto = `${e.valor} Alma(s) de Shadowmourne (máx. 20): +${e.valor * 15} de Daño · toda la batalla`; n = e.valor; break;
        case 'cuervos': texto = `${e.valor} clon(es) de cuervo: cada uno absorbe un ataque enemigo contra Itachi`; n = e.valor; break;
        case 'oscuridad': texto = `${e.valor} de Oscuridad (máx. 3): con 3 se transforma en Saga Oscuro`; n = e.valor; break;
        case 'grayskull': texto = `${e.valor} de Poder de Grayskull (máx. 5): Golpe de Grayskull +15% por cada uno`; n = e.valor; break;
        case 'poderRobado': texto = `${e.valor} de Poder Robado (máx. 10): Poder de Grayskull +20% por cada uno`; n = e.valor; break;
        case 'orgullo': texto = `${e.valor} de Orgullo (máx. 5): Final Flash +15% por cada uno`; n = e.valor; break;
        case 'caminoJedi': texto = `Marca de ${porUid(e.fuente)?.nombre || 'Yoda'}: +5% a todas sus estadísticas · usa su Básico cuando Yoda usa su Básico o Especial`; break;
        case 'anticipar': texto = `Si un enemigo gana un turno adicional, juega uno antes que él${e.permanente ? ' · permanente' : ` · ${e.dur} ronda(s)`}`; n = e.permanente ? '∞' : e.dur; break;
        case 'hiraishin': texto = `Marca de ${porUid(e.fuente)?.nombre || 'Minato'}: al golpearlo, la consume y gana un turno extra · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'zona': texto = `${e.zona.nombre}: ${e.zona.desc} · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'sello': { const se = p.pasiva?.sello; texto = se ? `${se.nombre}: ${se.desc}` : ''; break; }
        case 'rival': texto = `Rival de ${porUid(e.fuente)?.nombre || 'Vegeta'}: recibe más daño de él`; break;
        case 'cargas': texto = `${e.valor} carga(s): su próximo movimiento que las consume hace más daño`; n = e.valor; break;
        case 'incite': texto = `Solo puede usar su Básico contra ${porUid(e.fuente)?.nombre || 'quien lo incitó'} · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'shield': texto = `Absorbe ${Math.round(e.valor)} de daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'pierce': texto = `+${Math.round(BUFFS.perforacion * 100)}% Penetración de escudo · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'fortaleza': texto = `+${Math.round(BUFFS.fortaleza * 100)}% Armadura · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'esquivar': texto = `${Math.round(BUFFS.esquivar * 100)}% de esquivar cada golpe · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'escudoSagrado': texto = `Bloquea ${e.valor} golpe(s) más (sin daño ni efectos)`; n = e.valor; break;
        case 'megaTaunt': texto = `Los ataques de área enemigos solo lo alcanzan a él · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'solarBurn': texto = `Las curaciones le hacen daño (ignora Armadura y Escudo) · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'aoeDodge': texto = `Esquiva los movimientos de área de los enemigos (daño y efectos) · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'stealth': texto = `Los enemigos no pueden elegirlo con ataques de un objetivo · se rompe al recibir daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'protect': texto = `+${Math.round(BUFFS.proteccion * 100)}% Resistencia · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'frenzy': texto = `+${Math.round(BUFFS.frenesi * 100)}% Prob. Crítico · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'haste': texto = `+${Math.round(BUFFS.celeridad * 100)}% Velocidad · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'bloodlust': texto = `+${Math.round(BUFFS.letalidad * 100)}% Daño Crítico · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'keen': texto = `+${Math.round(BUFFS.agudeza * 100)}% Puntería · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'agotar': texto = `−${Math.round(DEBUFFS.agotar * 100)}% de Daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'weaken': texto = `Recibe +${Math.round(DEBUFFS.debilitar * 100)}% de daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'expuesto': texto = `Recibe +${Math.round(DEBUFFS.expuesto * 100)}% de daño · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'camino': { const f = p.pasiva?.ciclo?.fases?.[e.valor]; texto = f ? `${f.nombre}: ${f.desc}` : ''; break; }
        case 'auraLuz': texto = `Las curaciones que recibe se multiplican ×${BUFFS.auraLuz} · ${e.dur} ronda(s)`; n = e.dur; break;
        case 'regen': texto = `Cura ${Math.round(BUFFS.regeneracion * 100)}% del HP máx. al inicio de su turno · ${e.permanente ? 'permanente' : `${e.dur} ronda(s)`}`; n = e.permanente ? '∞' : e.dur; break;
        case 'infect': texto = `Quien lo golpee recibe Veneno sin tirada${e.permanente ? ' · permanente' : ` · ${e.dur} ronda(s)`}`; n = e.permanente ? '∞' : e.dur; break;
        case 'fireAura': texto = `Quema (5%, 1 turno) al enemigo que lo golpee · ${e.permanente ? 'permanente' : `${e.dur} ronda(s)`}`; n = e.permanente ? '∞' : e.dur; break;
      }
      const fase = e.id === 'camino' ? p.pasiva?.ciclo?.fases?.[e.valor] : e.id === 'sello' ? p.pasiva?.sello : e.id === 'zona' ? e.zona : null;      // ciclo: se ve el icono y el nombre de la fase activa
      // capas/mega: para dibujar el bloque de hielo y las estrellas del Aturdimiento sobre la carta (solo visual)
      const extraVista = e.id === 'freeze' ? { capas: e.capas || 0, mega: !!e.mega } : e.id === 'stun' ? { mega: !!e.mega } : {};
      out.push(grupo(e.id, { nombre, texto, n, ...extraVista, ...(fase ? { nombre: fase.nombre, icono: fase.icono } : {}) }));
    }
    const ven = todos(p, 'poison');
    if (ven.length) out.push(grupo('poison', { nombre: `Veneno ×${ven.length}`, n: ven.length,
      texto: `${pctTxt(danoVeneno(ven))} por turno · duraciones: ${ven.map(x => x.dur).join(', ')}` }));
    const bom = todos(p, 'bomb');
    if (bom.length) out.push(grupo('bomb', { nombre: bom.length > 1 ? `Bomba ×${bom.length}` : 'Bomba', n: Math.min(...bom.map(x => x.contador)),
      texto: `Explota en ${bom.map(x => x.contador).join(', ')} ronda(s) · ${pctTxt(bom[0].valor)} HP máx. + 25% a sus aliados` }));
    return out;
  }
  function vista(p) {
    return {
      hp: Math.max(0, p.hp), maxHp: p.barra?.total || maxHp(p), escudo: p.escudo, muerto: p.muerto, esLider: p.esLider,
      stats: stats(p), desglose: desglose(p), estados: vistaEstados(p), cds: { ...p.cds }, silenciado: get(p, 'silence')?.categoria || null, bonos: { ...p.bonos }, inmune: p.inmune,
      invocaciones: todos(p, 'summon').map(e => ({ key: e.key, dur: e.dur, fresca: !!e.fresca, max: INVOCACIONES[e.key].dur })),
      forma: p.forma ? { nombre: p.forma.nombre, imagen: p.forma.imagen, emoji: p.forma.emoji, color: p.forma.color, turnos: p.forma.turnos, total: p.forma.total, permanente: !!p.forma.permanente, hastaMorir: !!p.forma.hastaMorir } : null,
      transformacion: p.transformacion ? { nombre: p.transformacion.nombre, pasiva: p.transformacion.pasiva?.nombre, movimientos: p.transformacion.movimientos.map(m => m.nombre) } : null,
      movs: p.movimientos, pasiva: p.pasiva, jefe: p.jefe ? { furia: p.jefe.furia } : null,
    };
  }
  function emitir(t, datos = {}, ...afectados) {
    const e = { t, ...datos };
    if (afectados.length) { e.s = {}; for (const p of afectados) if (p) e.s[p.uid] = vista(p); }
    EV.push(e);
    return e;
  }
  const ordenActual = () => ({ hechos: [...S.orden], actual: S.actual?.uid || null, pendientes: pendientes().map(p => p.uid) });

  // ================================================================ turnos
  function comparar(a, b) {
    return stats(b).spd - stats(a).spd || b.base.spd - a.base.spd || b.desempate - a.desempate;
  }
  const pendientes = () => P.filter(p => !p.muerto && !S.actuaron.has(p) && p !== S.actual).sort(comparar);
  const siguiente = () => P.filter(p => !p.muerto && !S.actuaron.has(p)).sort(comparar)[0];

  function iniciarRonda() {
    S.ronda++;
    // furia por rondas (Jefe de Raid): cada ronda el jefe pega más, en % de su daño de esa dificultad. tramos: [{ hasta, pct }], el último sin hasta.
    // Sus invocaciones escalan con sus estadísticas, así que también suben.
    const fr = opcionesRival.furiaRonda;
    if (fr && S.ronda >= fr.desde) for (const j of P.filter(x => x.lado === 'rival' && !x.muerto)) {
      const subeRonda = fr.tramos ? fr.tramos.find(t => t.hasta == null || S.ronda <= t.hasta).pct : fr.dmgPct;
      j.campana.dmgPct = (j.campana.dmgPct || 0) + subeRonda * (1 + (opcionesRival.dmgPct || 0));
      if (fr.texto && S.ronda === fr.desde) emitir('jefeFuria', { id: j.uid, texto: fr.texto }, j);
    }
    S.actuaron = new Set(); S.orden = [];
    for (const p of P) { p.desempate = rng(); p.usosPasiva = 0; p.turnosExtraRonda = {}; p.bonoRonda = {}; p.redirigidosRonda = 0; }
    for (const x of P) {                                    // pasiva "revivirRonda": muerto, cada inicio de ronda puede revivir (una vez por partida)
      const rr = x.pasiva?.revivirRonda;
      if (!rr || !x.muerto || x.revivioRonda || x.noRevivir || rng() >= rr.prob) continue;
      x.revivioRonda = true;
      emitir('pasiva', { id: x.uid, nombre: x.pasiva.nombre });
      revivir(x, rr.hp);
      if (rr.alRevivir) ejecutarAccion(x, rr.alRevivir, {});
    }
    emitir('ronda', { n: S.ronda, orden: ordenActual() });
    for (const l of P.filter(x => x.esLider && !x.muerto && x.lider?.alIniciarRonda)) {
      emitir('liderActua', { id: l.uid, nombre: l.lider.nombre });
      ejecutarAccion(l, l.lider.alIniciarRonda, {});
    }
    for (const p of P) {                                    // pasiva "efectoPropio": empieza con ese efecto y, si se le termina o se lo limpian,
      const ep = !p.muerto && p.pasiva?.efectoPropio;       // se le vuelve a aplicar al inicio de la ronda siguiente (p. ej. Veneno de Glicinia de Shinobu)
      if (ep && !get(p, ep.id)) aplicarEfecto(p, p, { ...ep });
    }
    for (const p of P) pasivas(p, 'alIniciarRonda', {});      // pasivas "al inicio de cada ronda" (p. ej. Modo Rikudo)
    for (const p of P) {                                    // zona: actúa al inicio de cada ronda mientras dure (p. ej. Luz de Dendera)
      const z = !p.muerto && get(p, 'zona');
      if (!z?.zona?.alIniciarRonda || !enemigosDe(p).length) continue;
      emitir('pasiva', { id: p.uid, nombre: z.zona.nombre });
      ejecutarAccion(p, z.zona.alIniciarRonda, {});
    }
    procesarReacciones();
  }

  function finRonda() {
    for (const l of P.filter(x => x.esLider && !x.muerto && x.lider?.alFinalRonda)) {   // líder: al final de cada ronda (p. ej. Símbolo de Esperanza)
      emitir('liderActua', { id: l.uid, nombre: l.lider.nombre });
      ejecutarAccion(l, l.lider.alFinalRonda, {});
    }
    for (const p of P) {                                    // reliquia "recuperaGolpes": cura X veces el HP perdido por golpes en la ronda
      const perdido = p.perdidoGolpesRonda || 0; p.perdidoGolpesRonda = 0;
      if (p.muerto || !perdido) continue;
      const m = pasivasDeReliquia(p).find(x => x.recuperaGolpes);
      if (m) curar(p, p, perdido * m.recuperaGolpes);
    }
    for (const x of P) if (x.convertido && x.convertido.hasta <= S.ronda) {   // reliquia "convertir": se acaba su tiempo
      const vivo = !x.muerto;
      x.lado = x.convertido.lado; x.convertido = null; x.noRevivir = true;
      if (vivo) { x.hp = 0; x.muerto = true; x.estados = []; x.escudo = 0; emitir('muerte', { a: x.uid, invocaciones: 0, lider: false }, x); emitir('bonoVisible', { a: x.uid, texto: '❄️ La runa lo libera' }, x); }
    }
    for (const p of P) if (!p.muerto) for (const m of pasivasDeReliquia(p)) {   // reliquia "crece" (p. ej. Armadura de Mithril)
      const c = m.crece; if (!c) continue;
      p.creceRel ||= {};
      const antes = p.creceRel[c.stat] || 0, nuevo = Math.min(c.max, antes + c.valor);
      if (nuevo <= antes) continue;
      const hpAntes = maxHp(p);
      p.creceRel[c.stat] = nuevo;
      if (c.stat === 'hpPct') { p.hp += maxHp(p) - hpAntes; emitir('actualizar', {}, p); }
    }
    const explotan = [], terminan = [];
    for (const p of P) {
      if (p.muerto) continue;
      for (const c of CATEGORIAS) if (p.cds[c] > 0) p.cds[c]--;
      if (p.formaBase && p.formaBase.cds !== p.cds) for (const c of CATEGORIAS) if (p.formaBase.cds[c] > 0) p.formaBase.cds[c]--;
      for (const e of p.estados) {
        // Regla general: un efecto aplicado a alguien que YA actuó en esta ronda no pierde duración al final de ella
        const salta = e.nuevo; e.nuevo = false;
        if (salta) continue;
        if (e.dur !== undefined) e.dur--;
        if (e.alTerminar && e.dur !== undefined && e.dur <= 0) terminan.push([p, e]);
        if (e.id === 'bomb') { e.contador--; if (e.contador <= 0) explotan.push([p, e]); }
      }
      todos(p, 'summon').filter(e => e.dur <= 0).forEach(e => emitir('invocacionExpira', { de: p.uid, key: e.key }));
      p.estados = p.estados.filter(e => (e.dur === undefined || e.dur > 0) && !(e.id === 'bomb' && e.contador <= 0));
    }
    for (const [p, b] of explotan) if (!p.muerto) explotarBomba(p, b, false);
    for (const x of P) if (x.muerto && x.revivePasivaRonda && x.revivePasivaRonda <= S.ronda) revivir(x);   // pasiva "revivir { rondaSiguiente }"
    for (const x of P) if (x.muerto && x.reviveRonda && x.reviveRonda <= S.ronda && !x.revivioReliquia) {   // reliquia "revivir"
      x.revivioReliquia = true; revivir(x, x.reviveRelHp);
      if (!x.muerto) emitir('bonoVisible', { a: x.uid, texto: '⏳ ¡Vuelve en el tiempo!' }, x);
    }
    // "alTerminar": al expirar el efecto (no si lo disipan o limpian), su dueño ejecuta la acción (p. ej. Gran Cuerno de Aldebarán)
    for (const [p, e] of terminan) { const d = porUid(e.duenoTerminar) || p; if (!d.muerto && enemigosDe(d).length) ejecutarAccion(d, e.alTerminar, {}); }
    procesarReacciones();
    emitir('finRonda', {}, ...P);
  }

  // Veneno escalonado: el más alto de la pila × multVeneno^(acumulaciones − 1)
  const danoVeneno = l => Math.max(...l.map(x => x.valor)) * DOT.multVeneno ** (l.length - 1);

  function inicioTurno(p) {
    if (get(p, 'regen')) curar(p, p, maxHp(p) * BUFFS.regeneracion);
    const q = get(p, 'burn');
    if (q) danoDoT(p, q.valor, 'burn', fuentesDe([q]));
    const v = todos(p, 'poison');
    if (v.length && !p.muerto) danoDoT(p, danoVeneno(v), 'poison', fuentesDe(v));
    const ag = get(p, 'aguja');                                   // Agujas Escarlata: la agonía crece con cada aguja
    if (ag && !p.muerto) danoDoT(p, ag.valor * DEBUFFS.agujaTurno, 'aguja', fuentesDe([ag]));
  }

  // Devuelve true si el personaje no puede elegir su acción este turno (perdió el turno o está poseído)
  function procesarControl(p) {
    const c = p.estados.find(e => CONTROL.pierdeTurno.includes(e.id) && (e.id !== 'freeze' || e.capas > 0));
    if (!c) return false;
    if (c.id === 'freeze') {       // hielo sin romper: pierde el turno y el hielo desaparece (el debuff sigue: −Velocidad)
      c.capas = 0;
      emitir('pierdeTurno', { id: p.uid, motivo: 'freeze' }, p);
      p.inmune = true; p.recienLiberado = true;
      emitir('controlFin', { id: p.uid }, p);
      return true;
    }
    c.turnos--;
    if (c.id === 'possess') {
      emitir('poseido', { id: p.uid, mega: !!c.mega }, p);
      const victimas = aliadosDe(p).filter(x => x !== p);
      const basico = p.movimientos.find(m => m.categoria === 'basico');
      if (victimas.length && basico) ejecutarMovimiento(p, basico, rng.elegir(victimas), { forzado: true });
    } else {
      emitir('pierdeTurno', { id: p.uid, motivo: c.id }, p);
    }
    if (p.muerto) return true;
    if (c.turnos <= 0) {
      quitar(p, c);
      p.inmune = true; p.recienLiberado = true;       // protección contra el bloqueo infinito
      emitir('controlFin', { id: p.uid }, p);
    } else if (c.mega && c.turnos === 1) {
      c.mega = false;
      emitir('actualizar', {}, p);
    }
    return true;
  }

  function terminarTurno(p) {
    if (get(p, 'blackPlague') && !p.muerto) pesteNegra(p);
    S.actuaron.add(p); S.orden.push(p.uid);
    const dren = p.pasiva?.drenajePropio;                  // p. ej. Modo Barión: quema su propia vida (nunca baja de 1 HP)
    if (dren && !p.muerto) {
      const d = Math.min(p.hp - 1, dren * maxHp(p));
      if (d > 0) { p.hp -= d; emitir('danoEfecto', { de: p.uid, a: p.uid, dano: d, escudo: 0, color: 0xf97316 }, p); }
    }
    for (const x of P) if (x.muerto && x.reviveEn > 0 && --x.reviveEn === 0) revivir(x);
    p.faseActiva = null;
    if (p.inmune && !p.recienLiberado) p.inmune = false;
    p.recienLiberado = false;
    for (const e of todos(p, 'summon')) e.fresca = false;
    if (p.forma && !p.forma.permanente && !p.forma.hastaMorir && !p.muerto) {   // la forma dura N turnos propios (el turno en que se transforma no cuenta)
      if (p.forma.recien) p.forma.recien = false;
      else if (--p.forma.turnos <= 0) revertir(p);
      else emitir('actualizar', {}, p);
    }
    S.actual = null;
  }

  // Peste Negra: reduce el HP máx. (5% del original, piso 25%). No es daño; el HP actual solo baja si queda por encima del nuevo máximo.
  // La pérdida es permanente (aunque se limpie) y se guarda como bono permanente negativo, así sigue en las transformaciones.
  function pesteNegra(p) {
    const perdido = p.pestePerdida || 0;
    const quita = Math.min(DEBUFFS.pesteNegra, 1 - DEBUFFS.pesteNegraPiso - perdido);
    if (quita <= 1e-9) return;
    p.pestePerdida = perdido + quita;
    p.permanente.hpPct = (p.permanente.hpPct || 0) - quita;
    if (!p.barra) p.hp = Math.min(p.hp, maxHp(p));
    emitir('bonoVisible', { a: p.uid, texto: `☠️ −${Math.round(quita * 100)}% HP máx.` }, p);
  }

  // pasiva "ciclo": al inicio de cada turno en que actúa pasa a la siguiente fase (empieza en la primera) y ejecuta su "alIniciar".
  // La fase activa da "bonoDano" a sus golpes y "alFinal" al terminar su movimiento (objetivo principal; en área, uno golpeado al azar).
  function avanzarCiclo(p) {
    const ci = p.pasiva?.ciclo;
    if (!ci || p.muerto) return;
    p.cicloIdx = p.cicloIdx == null ? 0 : (p.cicloIdx + 1) % ci.fases.length;
    const f = ci.fases[p.cicloIdx];
    p.faseActiva = f;
    let e = get(p, ci.efecto);
    if (!e) { e = { id: ci.efecto, permanente: true }; p.estados.push(e); }
    e.valor = p.cicloIdx;
    emitir('bonoVisible', { a: p.uid, texto: `${f.icono} ${f.nombre}` }, p);
    if (f.alIniciar) ejecutarAccion(p, f.alIniciar, { objetivo: p });
    procesarReacciones();
  }

  // pasiva "sello": rompe el sello (para siempre): el movimiento sellado queda listo al instante y ejecuta "alRomper"
  function romperSello(p) {
    if (!p.sellado || p.muerto) return;
    const se = p.pasiva.sello;
    p.sellado = false;
    quitar(p, get(p, 'sello'));
    p.cds[se.categoria] = 0;
    emitir('pasiva', { id: p.uid, nombre: p.pasiva.nombre });
    emitir('bonoVisible', { a: p.uid, texto: se.textoRomper || '🔓 ¡Sello roto!' }, p);
    if (se.alRomper) ejecutarAccion(p, se.alRomper, { objetivo: p });
    emitir('actualizar', {}, p);
  }

  function comprobarFin() {
    if (S.fin) return true;
    const gj = vivos('jugador').length, gr = vivos('rival').length;
    if (gj && gr) return false;
    S.fin = { ganador: gj ? 'jugador' : 'rival', ronda: S.ronda };
    emitir('fin', S.fin);
    return true;
  }

  // Límite de rondas: gana quien tenga más personajes vivos; mismo número = empate
  function finPorLimite() {
    const gj = vivos('jugador').length, gr = vivos('rival').length;
    S.fin = { ganador: gj > gr ? 'jugador' : gr > gj ? 'rival' : 'empate', ronda: S.ronda, limite: true };
    emitir('fin', S.fin);
  }

  function avanzar() {
    while (!comprobarFin()) {
      let n = S.ronda ? siguiente() : null;
      if (!n) {
        if (S.ronda) { finRonda(); if (comprobarFin()) return; if (S.ronda - S.rondaBase >= (opcionesRival.limiteRondas ?? LIMITE_RONDAS)) { finPorLimite(); return; } }
        iniciarRonda();
        n = siguiente();
        if (!n) return;
      }
      S.actual = n;
      emitir('turno', { id: n.uid, orden: ordenActual() }, n);
      inicioTurno(n);
      if (comprobarFin()) return;
      if (n.muerto) { terminarTurno(n); continue; }
      if (procesarControl(n)) { terminarTurno(n); continue; }
      const ops = opciones(n);
      if (!ops.some(o => o.disponible)) {            // Silencio (o Silencio + Miedo): lo único listo está bloqueado -> pierde el turno
        emitir('pierdeTurno', { id: n.uid, motivo: 'silence' }, n);
        n.inmune = true; n.recienLiberado = true;
        terminarTurno(n); continue;
      }
      avanzarCiclo(n);
      if (comprobarFin()) return;
      pasivas(n, 'alIniciarTurno', { objetivo: n });
      if (comprobarFin()) return;
      if (n.pasiva?.formas) n.formaPendiente = true;   // pasiva "formas": al inicio de su turno elige una forma (p. ej. Luke)
      S.esperando = esperaDe(n);
      return;
    }
  }

  // Lo que espera el juego del personaje: sus opciones y, si tiene una forma por elegir, cuáles puede elegir
  const esperaDe = p => ({ id: p.uid, opciones: opciones(p), ...(p.formaPendiente ? { formas: Object.keys(p.pasiva.formas) } : {}) });
  // Formas (p. ej. Djem So, Soresu y Ataru de Luke): cada una aplica sus acciones al portador (buffs hasta el final de la ronda)
  function aplicarForma(dueno, t, id) {
    const f = dueno.pasiva?.formas?.[id];
    if (!f || t.muerto) return;
    const propia = t === dueno;                      // la elige al inicio de su turno: reemplaza la forma anterior y dura una ronda completa
    if (propia) t.estados = t.estados.filter(e => !e.deForma);
    const antes = new Set(t.estados);
    emitir('bonoVisible', { a: t.uid, texto: `${f.icono} ${f.nombre}` }, t);
    for (const acc of f.acciones) ejecutarAccion(t, { ...acc, a: 'propio' }, { objetivo: t, ejecutor: t });
    if (propia) for (const e of t.estados) if (!antes.has(e)) { e.deForma = true; e.nuevo = true; }   // nuevo: no pierde duración al final de esta ronda
    if (propia) emitir('actualizar', {}, t);
  }
  // Si nadie eligió (IA, auto-batalla o repetición sin forma): elige la que más le conviene, sin azar
  function formaAuto(p, categoria) {
    const l = Object.keys(p.pasiva.formas), fa = p.pasiva.formaAuto || {};   // formaAuto { herido, ataque, normal }
    const pref = p.hp / maxHp(p) < .6 ? fa.herido : categoria === 'especial' || categoria === 'over' ? fa.ataque : fa.normal;
    return l.includes(pref) ? pref : l[0];
  }

  // Incitar: quien lo aplicó (si sigue vivo); mientras dure, solo puede usar el Básico y solo contra él
  const incitadoPor = p => { const e = get(p, 'incite'); const f = e && porUid(e.fuente); return f && !f.muerto && f.lado !== p.lado ? f : null; };
  // requiereInvocaciones { key, o, oActiva }: tiene esa invocación, al menos `o` invocaciones activas, o la invocación `oActiva`
  const puedeSacrificar = (p, r) => { const l = todos(p, 'summon'); return l.some(e => e.key === r.key || e.key === r.oActiva) || l.length >= r.o; };
  // Silencio bloquea su categoría; Miedo bloquea Especial y Over (también si los usaría una pasiva o reacción)
  const movBloqueado = (p, categoria) => get(p, 'silence')?.categoria === categoria || (categoria !== 'basico' && !!get(p, 'fear'));
  function opciones(p) {
    const inc = incitadoPor(p);
    return p.movimientos.map(m => ({
      categoria: m.categoria,
      agotado: !!(m.unaVez && p.usados?.has(m.nombre)),     // unaVez: solo se puede usar una vez por partida
      sellado: !!(p.sellado && p.pasiva.sello.categoria === m.categoria),
      sinCaidos: !!(m.requiereAliadoCaido && !P.some(x => x.lado === p.lado && x.muerto && x !== p)),   // p. ej. Edo Tensei
      sinSacrificio: !!(m.requiereInvocaciones && !puedeSacrificar(p, m.requiereInvocaciones)),          // p. ej. Canto del Dios del Sol
      miedo: m.categoria !== 'basico' && !!get(p, 'fear'),
      disponible: !(p.sellado && p.pasiva.sello.categoria === m.categoria) && !(m.requiereAliadoCaido && !P.some(x => x.lado === p.lado && x.muerto && x !== p)) && (p.cds[m.categoria] || 0) === 0 && !movBloqueado(p, m.categoria) && (!inc || m.categoria === 'basico')
        && !(m.unaVez && p.usados?.has(m.nombre)) && !(m.requiereInvocaciones && !puedeSacrificar(p, m.requiereInvocaciones)),
      cd: p.cds[m.categoria] || 0,
      objetivos: objetivosValidos(p, m).map(t => t.uid),
    }));
  }
  // ================================================================ turnos especiales
  // Anticipar (buff o pasiva): cuando un enemigo gana un turno extra, quien tiene Anticipar juega un turno ANTES de que el
  // enemigo lo tome. Los turnos regalados (turnoExtra a otro) se juegan al terminar el turno de quien los dio. Ninguno de los
  // dos es un turno normal: sin DoT, Regeneración ni control y no baja cooldowns (igual que un turno extra), y no activan Anticipar.
  function ganoTurnoExtra(t) {
    for (const x of P) if (!x.muerto && x.lado !== t.lado && get(x, 'anticipar') && !S.anticipan.includes(x)) S.anticipan.push(x);
  }
  const puedeJugar = x => x && !x.muerto && !conControl(x) && opciones(x).some(o => o.disponible);
  function turnoEspecial(x, texto) {
    x.turnoEspecial = true; S.actual = x;
    emitir('turnoExtra', { id: x.uid, texto }, x);
    emitir('bonoVisible', { a: x.uid, texto }, x);
    S.esperando = { id: x.uid, opciones: opciones(x) };
  }
  // Qué pasa después de que alguien actúa: Anticipar > su turno extra > fin de su turno > turnos regalados > siguiente en la ronda
  function seguirTras(a) {
    if (!comprobarFin()) {
      let x; while ((x = S.anticipan.shift()) && !puedeJugar(x));
      if (x) { if (!a.turnoEspecial) S.reanudar = a; return turnoEspecial(x, '🔮 ¡Anticipar!'); }
    }
    if (a.turnoEspecial) {
      if (a.turnosExtra > 0 && !comprobarFin() && puedeJugar(a)) {   // ganó un turno extra durante su turno especial: lo juega ya
        a.turnosExtra--;
        emitir('turnoExtra', { id: a.uid }, a);
        S.esperando = { id: a.uid, opciones: opciones(a) };
        return;
      }
      a.turnosExtra = 0; a.turnoEspecial = false;
      const r = S.reanudar; S.reanudar = null;
      if (r) { S.actual = r; return seguirTras(r); }     // vuelve con quien iba a tomar su turno extra
      return siguienteDeCola();
    }
    if (a.turnosExtra > 0 && !a.muerto && !comprobarFin() && opciones(a).some(o => o.disponible)) {   // turno extra: sin DoT, Regeneración ni control; no baja cooldowns
      a.turnosExtra--;
      emitir('turnoExtra', { id: a.uid }, a);
      S.esperando = { id: a.uid, opciones: opciones(a) };
      return;
    }
    a.turnosExtra = 0;
    terminarTurno(a);
    siguienteDeCola();
  }
  function siguienteDeCola() {
    let x; while (!comprobarFin() && (x = S.cola.shift())) if (puedeJugar(x)) return turnoEspecial(x, '✨ Turno adicional');
    S.cola = [];
    avanzar();
  }

  function objetivosValidos(p, m) {
    const inc = incitadoPor(p);
    if (inc && m.categoria === 'basico' && m.objetivo === 'enemigo') return [inc];
    if (m.objetivo === 'enemigo') return m.ignoraProvocacion ? enemigosDe(p) : conSigilo(conProvocacion(enemigosDe(p)));   // ignoraProvocacion: también ignora Sigilo
    if (m.objetivo === 'aliado') return aliadosDe(p);
    return [];
  }
  // Esquiva Área: los movimientos de "todos los enemigos" (daño y efectos) no lo alcanzan
  function sinEsquiva(lista) {
    const mega = lista.filter(x => get(x, 'megaTaunt'));   // Mega Provocación: el área enemiga solo lo alcanza a él (p. ej. Luke)
    if (mega.length) lista = mega;
    const fuera = lista.filter(x => get(x, 'aoeDodge'));
    for (const x of fuera) emitir('esquiva', { a: x.uid });
    return lista.filter(x => !fuera.includes(x));
  }
  // Sigilo: no se puede elegir con ataques de un objetivo (si todos lo tienen, no cuenta)
  function conSigilo(lista) {
    const visibles = lista.filter(x => !get(x, 'stealth'));
    return visibles.length ? visibles : lista;
  }
  // cualquier daño que baje HP o Escudo rompe el Sigilo
  // fuente: quién causó el daño (personaje), o lista [[personaje, fracción], ...] si se reparte (p. ej. Venenos de varios)
  function recibioDano(t, cantidad, fuente = null) {
    const real = Math.max(0, cantidad - Math.max(0, -t.hp));        // sin el daño sobrante del golpe que mata
    t.est.recibido += real;
    const reparto = !fuente ? [] : Array.isArray(fuente) ? fuente : [[fuente, 1]];
    for (const [f, frac] of reparto) if (f && f.lado !== t.lado) f.est.dano += real * frac;
    const ultimo = reparto.filter(([f]) => f && f.lado !== t.lado).sort((x, y) => y[1] - x[1])[0];
    if (ultimo) t.ultimoDanoDe = ultimo[0];
    if (t.pasiva?.rival && cantidad > 0 && !t.muerto) revisarTransformacion(t);
    if (t.pasiva?.transformarSi && cantidad > 0 && !t.muerto && t.hp > 0) revisarTransformarSi(t);
    if (t.jefe && !t.jefe.furia && t.hp > 0 && t.hp < t.jefe.umbral * maxHp(t)) {   // Jefe: entra en furia una vez
      t.jefe.furia = true;
      t.campana.dmgPct = (t.campana.dmgPct || 0) + t.jefe.dmgPct;
      t.campana.spdPct = (t.campana.spdPct || 0) + t.jefe.spdPct;
      emitir('jefeFuria', { id: t.uid, texto: `🔥 ¡FURIA! +${Math.round(t.jefe.dmgPct * 100)}% Daño y +${Math.round(t.jefe.spdPct * 100)}% Velocidad` }, t);
    }
    const rs = t.sellado && t.pasiva.sello.romper;
    if (rs?.hpMenor && t.hp > 0 && t.hp < rs.hpMenor * maxHp(t)) romperSello(t);
    const s = cantidad > 0 && !t.muerto && get(t, 'stealth');
    if (s) { quitar(t, s); emitir('sigiloRoto', { a: t.uid }, t); }
    for (const e of t.estados) if (EFECTOS[e.id]?.acumulaDano && real > 0) { e.valor = (e.valor || 0) + real; emitir('actualizar', {}, t); }   // marca acumuladora (p. ej. Marca del Demonio)
    // pasiva "cargasAlRecibirDano": CUALQUIER daño recibido (golpe, DoT o efecto) le da 1 carga (p. ej. The One de Escanor)
    const cd = t.pasiva?.cargasAlRecibirDano;
    if (cd && cantidad > 0 && t.hp > 0 && !t.muerto) ganarCargas(t, 1, cd.max, cd.efecto);
    // pasiva "curaAlRecibirDe": el daño de un enemigo que tiene ese efecto lo cura un % (con `siPropio`: solo si él tiene ese otro efecto)
    const cr = t.pasiva?.curaAlRecibirDe, at = fuente && !Array.isArray(fuente) ? fuente : null;
    if (cr && cantidad > 0 && t.hp > 0 && !t.muerto && at && at.lado !== t.lado && get(at, cr.efecto) && (!cr.siPropio || get(t, cr.siPropio))) {
      emitir('bonoVisible', { a: t.uid, texto: cr.texto || '¡Absorbe el daño!' }, t);
      curar(t, t, real * cr.pct);
    }
    // gatillo "alRecibirDano": CUALQUIER daño recibido (golpe, DoT o efecto). El daño de danoPorCuracion no lo activa: dos Nezuko se rebotarían sin fin
    if (cantidad > 0 && t.hp > 0 && !t.muerto && !repartiendoCuracion) pasivas(t, 'alRecibirDano', { atacante: at });
  }
  const porUid = uid => uid && P.find(p => p.uid === uid);
  // tiene un Control que le quita turnos (aturdido, poseído o con hielo sin romper)
  // un movimiento con "iaMinEnemigosCon { efecto, min }" solo conviene si al menos min enemigos vivos (o todos, si quedan menos) tienen ese
  // efecto (p. ej. Mil Cortes Divinos cura a los enemigos: solo vale la pena con Quemadura Solar). Lo usan la IA y los contraataques.
  const movimientoConviene = (a, m) => { const c = m.iaMinEnemigosCon; if (!c) return true; const en = enemigosDe(a); return en.filter(x => get(x, c.efecto)).length >= Math.min(c.min, en.length); };
  const conControl = p => p.estados.some(e => CONTROL.pierdeTurno.includes(e.id) && (e.id !== 'freeze' || e.capas > 0));
  function ganarCargas(p, n, max, id = 'cargas') {          // id: tipo de carga ('cargas' = Furia Dorada, 'orgullo' = Orgullo Sayajin…)
    let e = get(p, id);
    if (!e) { e = { id, valor: 0 }; p.estados.push(e); }
    const antes = e.valor; e.valor = Math.min(max, e.valor + n);
    if (e.valor !== antes) emitir('actualizar', {}, p);
    const bc = p.pasiva?.bonoPorCarga;         // pasiva "bonoPorCarga": cada carga ganada da un bono permanente (si es HP máx., el actual sube lo mismo)
    if (bc && bc.efecto === id && e.valor > antes) {
      const hpAntes = maxHp(p);
      for (const [stat, pct] of Object.entries(bc.bonos || { [bc.stat]: bc.pct }))   // bonos: { stat: pct, ... } = varias estadísticas por carga (p. ej. Héroe Caído)
        p.permanente[stat] = (p.permanente[stat] || 0) + (e.valor - antes) * pct;
      const sube = maxHp(p) - hpAntes;
      if (sube > 0) { p.hp += sube; p.hpGanadoCargas = (p.hpGanadoCargas || 0) + sube; }
    }
    const am = p.pasiva?.alMaxCargas;          // pasiva "alMaxCargas": al llegar al máximo por primera vez, ejecuta una acción (p. ej. Provocación permanente)
    if (am && am.efecto === id && e.valor >= max && antes < max && !p.maxCargasHecho) {
      p.maxCargasHecho = true;
      if (am.texto) emitir('bonoVisible', { a: p.uid, texto: am.texto }, p);
      for (const acc of [].concat(am.accion)) ejecutarAccion(p, acc, { objetivo: p, ejecutor: p });
    }
    const tc = p.pasiva?.transformarConCargas;       // al juntar N cargas: se transforma (consume las cargas); p. ej. Saga → Saga Oscuro
    if (tc && tc.efecto === id && e.valor >= tc.cargas && !p.forma && p.transformacion && !p.transformando && (!tc.soloLider || p.esLider)) {   // soloLider: solo si es el líder del equipo
      p.transformando = true;
      reacciones.push(() => {
        p.transformando = false;
        if (p.muerto || p.forma) return;
        if (!tc.conserva) quitar(p, get(p, id));   // conserva: las cargas (y sus bonos) siguen después de transformarse (p. ej. Anakin → Vader)
        transformar(p, tc.turnos);
      });
    }
  }
  // ---------------------------------------------------------------- Rivalidad (pasiva "rival"): marca a un enemigo como su Rival
  // Rival = Goku si está en el equipo enemigo; si no, el enemigo con más Daño. Si el Rival muere, bono permanente y nuevo Rival.
  const tieneBuff = t => t.estados.some(e => EFECTOS[e.id]?.tipo === 'buff' && e.id !== 'summon');   // algún buff activo (sin contar invocaciones)
  const esRival = (v, t) => t.estados.some(e => e.id === 'rival' && e.fuente === v.uid);
  function elegirRival(v, avisar = true) {
    const l = enemigosDe(v);
    if (!l.length) return;
    const r = l.find(x => x.id === (v.pasiva?.rival?.id || 'goku')) || l.reduce((x, y) => stats(y).dmg > stats(x).dmg ? y : x);
    r.estados.push({ id: 'rival', fuente: v.uid, permanente: true });
    if (avisar) emitir('efecto', { a: r.uid, id: 'rival', texto: `👑 Nuevo Rival de ${v.nombre}` }, r);
  }
  function ganarOrgullo(p, n) {
    const rv = p.pasiva?.rival;
    if (!rv || rv.sinOrgullo || p.muerto) return;          // sinOrgullo: solo la Rivalidad, sin cargas de Orgullo (p. ej. Garou)
    ganarCargas(p, n, rv.max || 5, 'orgullo');
    revisarTransformacion(p);
  }
  // transformación automática: al llegar a N de Orgullo o al bajar de cierto % de HP (una vez; se hace al terminar la acción en curso)
  function revisarTransformacion(p) {
    const tc = p.pasiva?.rival?.transformar;
    if (!tc || p.forma || p.muerto || !p.transformacion || p.transformando) return;
    if ((get(p, 'orgullo')?.valor || 0) >= tc.cargas || p.hp / maxHp(p) < tc.hp) {
      p.transformando = true;
      reacciones.push(() => { p.transformando = false; if (!p.forma && !p.muerto) transformar(p); });
    }
  }
  // pasiva "transformarSi { hpMenor, invocacion, consumir }": se transforma (al terminar la acción en curso) si su HP está en hpMenor o menos
  // y tiene esa invocación activa; con consumir, la invocación desaparece (p. ej. Marik → Ra Modo Fénix con el Dragón Alado de Ra)
  function revisarTransformarSi(p) {
    const ti = p.pasiva?.transformarSi;
    if (!ti || p.forma || p.muerto || !p.transformacion || p.transformando) return;
    if (p.hp / maxHp(p) > ti.hpMenor || !todos(p, 'summon').some(e => e.key === ti.invocacion)) return;
    p.transformando = true;
    reacciones.push(() => {
      p.transformando = false;
      if (p.forma || p.muerto) return;
      const e = todos(p, 'summon').find(x => x.key === ti.invocacion);
      if (!e || p.hp / maxHp(p) > ti.hpMenor) return;
      if (ti.consumir) { quitar(p, e); emitir('invocacionRetira', { de: p.uid, key: e.key }, p); }
      transformar(p, ti.turnos);
      if (ti.hp) { p.hp = Math.max(p.hp, maxHp(p) * ti.hp); emitir('actualizar', {}, p); }   // hp: renace con ese % de vida (p. ej. el Fénix)
    });
  }
  function revivir(x, hpPct) {
    if (x.noRevivir) return;                         // p. ej. un esclavo de Frostmourne que ya cumplió su tiempo
    if (!enemigosDe(x).length) return;               // la partida ya terminó
    Object.assign(x, { muerto: false, estados: [], escudo: 0, inmune: false, recienLiberado: false, reviveEn: 0, reviveRonda: 0, revivePasivaRonda: 0 });
    for (const id of x.pasiva?.efectosPermanentes || []) x.estados.push({ id, permanente: true });
    x.hp = maxHp(x) * (hpPct ?? x.pasiva?.revivir?.hp ?? 1);
    x.revivido = true;                               // volvió a la vida al menos una vez (acción "ejecutar" con soloRevividos, p. ej. Tirion)
    if (x.pasiva?.rival) elegirRival(x);
    emitir('revivir', { a: x.uid, nombre: x.pasiva?.revivir && hpPct == null ? x.pasiva.nombre : '' }, x);
    const ar = x.pasiva?.alRevivir;                  // pasiva "alRevivir { prob, accion }": al revivir (por cualquier medio) tira la probabilidad (p. ej. Dark Wukong)
    if (ar && !x.muerto && rng() < (ar.prob ?? 1)) {
      emitir('pasiva', { id: x.uid, nombre: x.pasiva.nombre });
      for (const acc of [].concat(ar.accion)) ejecutarAccion(x, acc, {});
    }
  }
  // reparto del daño de un DoT entre quienes lo aplicaron (cada acumulación recuerda su "fuente")
  const fuentesDe = estados => { const tot = estados.reduce((s, e) => s + (e.valor || 0), 0) || 1; return estados.map(e => [porUid(e.fuente), (e.valor || 0) / tot]); };
  // Provocación: si algún candidato la tiene, los ataques de un solo objetivo solo pueden ir a ellos
  function conProvocacion(lista) {
    const prov = lista.filter(x => get(x, 'taunt'));
    return prov.length ? prov : lista;
  }

  // ================================================================ daño
  function reduccion(t, categoria) {
    let r = 0;
    for (const l of lideresDe(t)) if (l.lider?.reduccion?.categoria === categoria) r += l.lider.reduccion.pct;
    for (const p of aliadosDe(t)) {                      // pasiva "reduccionAliados": todo su equipo recibe menos daño mientras no tenga X
      const ra = p.pasiva?.reduccionAliados;
      if (ra && !(ra.salvoSi && get(p, ra.salvoSi))) r += ra.pct;
    }
    if (categoria === 'golpe' && get(t, 'frostAura')) r += BUFFS.auraGelida;   // Aura Gélida
    const rp = t.pasiva?.reduccionPropia;                  // pasiva: reduce el daño que recibe él mismo (p. ej. Aldebarán)
    if (rp?.categoria === categoria) r += rp.pct;
    return Math.min(r, .9);
  }
  // pasiva "intocable" (p. ej. Yoda): no recibe daño de ningún tipo mientras viva algún aliado suyo
  const inmuneCon = t => !!t.pasiva?.inmuneCon && !t.muerto && t.pasiva.inmuneCon.every(id => get(t, id));   // pasiva: inmune a daño y debuffs mientras tenga esos efectos (p. ej. Luke)
  const intocable = t => (!!t.pasiva?.intocable && !t.muerto && aliadosDe(t).some(x => x !== t)) || inmuneCon(t);
  // pasiva "inmuneGolpes": no recibe daño de golpes de movimientos de un objetivo ni multigolpe (los de área, DoT y daño por efecto sí),
  // mientras viva algún aliado suyo. Los efectos de esos golpes sí le entran. P. ej. Nakime
  const inmuneGolpe = (t, mov) => !!t.pasiva?.inmuneGolpes && !t.muerto && mov.objetivo !== 'todosEnemigos' && !mov.area && aliadosDe(t).some(x => x !== t);
  // Clase de un movimiento: 'aoe' (a todos los enemigos o de área), 'mh' (varios golpes) o 'st' (un solo golpe)
  const claseMov = mov => mov.objetivo === 'todosEnemigos' || mov.area ? 'aoe' : (mov.golpes || 1) > 1 ? 'mh' : 'st';
  // pasiva "inmuneMovSegun { efecto: clase }": mientras tenga ese efecto, los movimientos enemigos de esa clase no le hacen daño
  // ni le ponen debuffs (DoT y daño por efecto sí). P. ej. Luke: Provocación → ST, Mega Provocación → AOE
  const inmuneMov = (t, mov, a) => !!t.pasiva?.inmuneMovSegun && !!mov && !t.muerto && a && a.lado !== t.lado
    && Object.entries(t.pasiva.inmuneMovSegun).some(([id, clase]) => get(t, id) && claseMov(mov) === clase);
  function repartir(t, d, pen) {
    if (intocable(t)) { emitir('inmune', { a: t.uid, texto: 'Intocable' }); return { aHp: 0, aEsc: 0 }; }
    let aHp = d * Math.min(pen, 1), aEsc = d - aHp;
    if (t.escudo > 0) { const abs = Math.min(t.escudo, aEsc); t.escudo -= abs; aHp += aEsc - abs; aEsc = abs; }
    else { aHp += aEsc; aEsc = 0; }
    t.hp -= aHp;
    // pasiva "acumulaEscudos": suma (oculto) todo el daño que absorben los Escudos de su equipo; se libera con la acción
    // "liberarReserva" (p. ej. Doctor Doom en Castigo del Dios Emperador)
    if (aEsc > 0) for (const p of aliadosDe(t)) if (p.pasiva?.acumulaEscudos) p.reservaEscudos = (p.reservaEscudos || 0) + aEsc;
    return { aHp, aEsc };
  }
  const baseDe = (p, escala) => (ESCALADO[escala || 'dano'])(stats(p));

  // Un GOLPE: Crítico -> (Miedo) -> (quiebre de Congelación) -> Armadura -> reducciones -> Penetración de escudo/Escudo
  function golpear(a, t, mov, ctx) {
    const sa = stats(a), st = stats(t);
    let d = baseDe(a, mov.escala) * mov.pct * (1 + (a.bonos[mov.categoria] || 0));
    const bho = mov.baseHpObjetivo;   // base = pct × HP máx. del objetivo (jefes: su HP de referencia) × (1 + Daño final / porDano). P. ej. Explosión de Galaxias
    if (bho) {
      // Mega Provocación: el área solo alcanza al tanque, pero el golpe se calcula con el HP de TODOS los enemigos (repartido si hay varios tanques)
      const tanques = mov.objetivo === 'todosEnemigos' && t.lado !== a.lado && get(t, 'megaTaunt') ? enemigosDe(a).filter(x => get(x, 'megaTaunt')) : null;
      const hp = tanques ? enemigosDe(a).reduce((s, x) => s + hpPorcentual(x), 0) / tanques.length : hpPorcentual(t);
      d = bho.pct * hp * (1 + sa.dmg / (bho.porDano || 1000)) * (1 + (a.bonos[mov.categoria] || 0));
    }
    if (mov.bonoPorHpPerdido) {      // +X% por cada tramo completo de HP perdido del atacante
      const tramos = Math.floor((1 - a.hp / maxHp(a)) / mov.bonoPorHpPerdido.cada + 1e-9);
      d *= 1 + Math.max(0, tramos) * mov.bonoPorHpPerdido.pct;
    }
    if (ctx.cargas && mov.consumeCargas) d *= 1 + ctx.cargas * mov.consumeCargas.pct;   // cargas consumidas por este movimiento
    if (mov.bonoPorCargasPropias) d *= 1 + (get(a, mov.bonoPorCargasPropias.efecto)?.valor || 0) * mov.bonoPorCargasPropias.pct;   // + % por cada carga que tiene (sin gastarlas; p. ej. Tengo el Terreno Elevado)
    if (a.pasiva?.rival && esRival(a, t)) d *= 1 + a.pasiva.rival.bono;      // Rivalidad: más daño a su Rival
    if (mov.bonoRival && esRival(a, t)) d *= 1 + mov.bonoRival;              // movimiento: +X% extra si el objetivo es su Rival (p. ej. Garou)
    for (const bc of [].concat(mov.bonoContra || [])) if ([].concat(bc.efecto).some(id => get(t, id))) d *= 1 + bc.pct;   // p. ej. Kirin contra quemados; lista: cada uno multiplica (Inosuke)
    const agujas = mov.consumeAgujas && get(t, 'aguja');     // Antares: +X% por cada aguja del objetivo (y las consume)
    if (agujas) { d *= 1 + agujas.valor * mov.consumeAgujas.pct; quitar(t, agujas); emitir('bono', { id: a.uid, texto: `📍 Antares ×${agujas.valor}` }, a, t); }
    if (mov.bonoSiObjetivoMasHp && t.hp > a.hp) d *= 1 + mov.bonoSiObjetivoMasHp;   // p. ej. Asesino de Dioses
    if (mov.bonoPorEscudoPropio) d += a.escudo * mov.bonoPorEscudoPropio;   // + % de su propio Escudo (no lo gasta)
    const bh = mov.bonoPorHpGanado;          // + % del HP máx. que ganó con sus cargas (con `si`: solo si cumple esa condición)
    if (bh && a.hpGanadoCargas && cumple(bh.si, { ejecutor: a, objetivo: t })) d += a.hpGanadoCargas * bh.pct;
    const dv = a.pasiva?.danoPorVelocidad;     // pasiva: +X% de daño por cada punto de Velocidad que le saca al objetivo (con tope)
    if (dv && t.lado !== a.lado) { const dif = stats(a).spd - stats(t).spd; if (dif > 0) d *= 1 + Math.min(dif * dv.pct, dv.max); }
    const bb = a.pasiva?.bonoPorBuffsObjetivo;   // pasiva: +X% de daño por cada buff activo del objetivo (sin contar invocaciones), con tope
    if (bb && t.lado !== a.lado) d *= 1 + Math.min(t.estados.filter(e => EFECTOS[e.id]?.tipo === 'buff' && e.id !== 'summon').length * bb.pct, bb.max ?? 9);
    for (const l of lideresDe(a)) if (l.lider?.bonoContraConBuff && t.lado !== a.lado && tieneBuff(t)) d *= 1 + l.lider.bonoContraConBuff;
    for (const l of lideresDe(a)) if (l.lider?.bonoContraControl && t.lado !== a.lado && t.estados.some(e => EFECTOS[e.id]?.tags.includes('Control'))) d *= 1 + l.lider.bonoContraControl;   // líder: +X% a enemigos con Control
    const bm = mov.bonoPorMarca;               // movimiento: +X% por cada carga de SU marca en el objetivo; con consume, las quita
    const mkb = bm && t.estados.find(e => e.id === bm.marca && e.fuente === a.uid);
    if (mkb) { d *= 1 + (mkb.valor || 1) * bm.pct; if (bm.consume) quitar(t, mkb); }   // líder: +X% a enemigos con buffs
    for (const l of lideresDe(a)) if (l.lider?.bonoDanoConEscudo && a.escudo > 0) d *= 1 + l.lider.bonoDanoConEscudo;   // líder: +X% de daño a los aliados con Escudo
    for (const p of aliadosDe(a)) {          // pasiva "auraContra": TODO su equipo (incluido él) hace +X% a enemigos con esos efectos
      const ac = p.pasiva?.auraContra;
      if (ac && t.lado !== a.lado && [].concat(ac.efecto).some(id => get(t, id))) d *= 1 + ac.pct;
    }
    const dc = a.pasiva?.danoPorCargas;       // pasiva: +X% de daño por cada carga de un contador (p. ej. Destrucción de Antares)
    if (dc) d *= 1 + (get(a, dc.efecto)?.valor || 0) * dc.pct;
    const ej = a.pasiva?.enemigoJurado;       // pasiva: +X% de daño a un personaje concreto (p. ej. Antares ↔ Sun Jin Woo)
    if (ej && t.lado !== a.lado && t.id === ej.id) d *= 1 + ej.bono;
    if (a.pasiva?.multiplicaDano) d *= a.pasiva.multiplicaDano;   // pasiva: multiplica el daño de todos sus golpes (no DoT; p. ej. Dark Wukong ×3)
    const bc = a.pasiva?.bonoContra;          // pasiva: +X% de daño a enemigos con un efecto (p. ej. Reptile contra envenenados)
    if (bc && [].concat(bc.efecto).some(id => get(t, id))) d *= 1 + bc.pct;
    const fz = ctx.fase !== undefined ? ctx.fase : (S.actual === a && mov.categoria !== 'invocacion' ? a.faseActiva : null);   // ciclo: bono de la fase (p. ej. Camino Asura)
    if (fz?.bonoDano && t.lado !== a.lado) d *= 1 + fz.bonoDano;
    if (mov.bonoPorDebuffs) {                // +pct por cada tipo distinto de debuff del objetivo (3 Venenos = 1 tipo)
      const tipos = new Set(t.estados.filter(e => EFECTOS[e.id]?.tipo === 'debuff').map(e => e.id));
      d *= 1 + tipos.size * mov.bonoPorDebuffs.pct;
    }
    if (mov.bonoPorDuracionDebuffs) {         // movimiento: +X% por cada ronda restante de los debuffs del atacante y del objetivo (con tope)
      const b = mov.bonoPorDuracionDebuffs, rondas = [...a.estados, ...t.estados].reduce((s, e) => s + (EFECTOS[e.id]?.tipo === 'debuff' ? e.dur || 0 : 0), 0);
      d *= 1 + Math.min(rondas * b.pct, b.max);
    }
    if (mov.bonoPorAcumulacion) {             // movimiento: +X% por cada acumulación de un efecto en el objetivo (con tope)
      const b = mov.bonoPorAcumulacion;
      d *= 1 + Math.min(todos(t, b.efecto).length, b.max ?? 99) * b.pct;
    }
    const garantizado = (mov.criticoSiObjetivoTiene && !!get(t, mov.criticoSiObjetivoTiene))   // p. ej. Rasengan contra marcados
      || (mov.criticoSiHpMin !== undefined && t.hp / maxHp(t) >= mov.criticoSiHpMin)
      || (mov.criticoSiMasRapido && stats(a).spd > stats(t).spd);          // p. ej. Totsuka: crítico seguro contra los más lentos
    let probCrit = sa.critRate + (mov.critExtra || 0), danoCrit = sa.critDmg;
    if (mov.critExtraSi && ctx.teniaAntes?.has(mov.critExtraSi.teniaAntes)) probCrit += mov.critExtraSi.pct;   // +crítico si ya tenía X antes del movimiento
    for (const l of lideresDe(a)) {          // líder "bonoCriticoContra": +Prob. y +Daño Crítico al golpear a un enemigo con ese efecto
      const b = l.lider?.bonoCriticoContra;
      if (b && t.lado !== a.lado && get(t, b.efecto)) { probCrit += b.critRate || 0; danoCrit += b.critDmg || 0; }
    }
    if (mov.objetivo === 'todosEnemigos' && mov.categoria !== 'invocacion')   // reliquia: +Daño Crítico en área (p. ej. Shadowmourne)
      for (const m of pasivasDeReliquia(a)) danoCrit += m.critDmgAoe || 0;
    const acc = a.pasiva?.acumulaCriticoContra;   // pasiva: cada golpe a un enemigo con X sube Prob. y Daño Crítico (permanente, con tope)
    if (acc && t.lado !== a.lado) {
      const e = acc.efecto === 'debuff' ? t.estados.find(x => EFECTOS[x.id]?.tipo === 'debuff') : get(t, acc.efecto);   // 'debuff': cualquier debuff
      if (e) {
        const inc = e.mega && acc.valorMega != null ? acc.valorMega : acc.valor;
        let subio = 0;
        for (const k of acc.stats || ['critRate', 'critDmg']) {          // stats: solo esas (p. ej. Ra: solo Daño Crítico)
          const antes = a.permanente[k] || 0, nuevo = Math.min(acc.tope, antes + inc);
          a.permanente[k] = nuevo; subio = Math.max(subio, nuevo - antes);
          if (k === 'critRate') probCrit += nuevo - antes; else danoCrit += nuevo - antes;
        }
        if (subio > 0) emitir('bonoVisible', { a: a.uid, texto: `+${Math.round(subio * 100)}% ${acc.stats?.length === 1 ? NOMBRE_STAT[acc.stats[0]] || acc.stats[0] : 'Prob. y Daño Crítico'}` }, a);
      }
    }
    const critico = !mov.sinCritico && (ctx.forzarCritico || garantizado || rng() < probCrit);   // sinCritico: este ataque no puede ser crítico
    if (critico && a.pasiva?.rival?.orgulloAlCritico) ganarOrgullo(a, 1);
    if (critico && t.pasiva?.rival?.orgulloAlRecibirCritico && t.lado !== a.lado) ganarOrgullo(t, 1);
    if (critico) d *= 1 + danoCrit;
    if (critico && t.lado !== a.lado && t.pasiva?.reduccionCriticos) d *= 1 - t.pasiva.reduccionCriticos;   // pasiva: recibe menos daño de golpes críticos (p. ej. Inosuke)
    for (const m of pasivasDeReliquia(a)) if (m.multiGolpe && mov.categoria !== 'invocacion') {   // reliquia: daño doble/triple
      let r = rng(), x = 1;
      for (const [prob, mult] of [...m.multiGolpe].sort((u, v) => v[1] - u[1])) { if (r < prob) { x = mult; break; } r -= prob; }
      if (x > 1) { d *= x; emitir('bonoVisible', { a: t.uid, texto: `¡Daño ×${x}!` }, t); }
    }
    if (a.sellado && a.pasiva.sello.dano) d *= 1 + a.pasiva.sello.dano;   // sello: p. ej. Arrogante = −10% de daño
    if (get(a, 'fear')) d *= CONTROL.miedoDano;
    let quiebre = false;
    const hielo = get(t, 'freeze');
    // 1 golpe = 1 capa rota (+8%). Un golpe de un movimiento que APLICA Congelación no rompe capas (ayuda a mantenerlas)
    if (hielo?.capas > 0 && !(mov.efectos || []).some(ef => ef.accion?.id === 'freeze')) {
      d *= 1 + CONTROL.quiebreCongelacion; quiebre = true; hielo.capas--;
      if (hielo.mega && ctx.acum) ctx.acum.rompioMega = true;
    }
    let ignora = mov.ignoraArmadura || 0;
    if (mov.ignoraArmaduraSi && get(t, mov.ignoraArmaduraSi.efecto)) ignora += mov.ignoraArmaduraSi.puntos;   // solo si el objetivo tiene X
    const dAntesArmadura = d;
    d *= 1 - Math.min(Math.max(0, st.armor - ignora), TOPES.armor);   // ignorar Armadura: resta puntos
    if (get(t, 'weaken')) d *= 1 + DEBUFFS.debilitar;
    if (get(t, 'expuesto')) d *= 1 + DEBUFFS.expuesto;
    d *= 1 - reduccion(t, 'golpe');
    const sinDano = inmuneGolpe(t, mov) || inmuneMov(t, S.movActual?.mov || mov, a);
    if (sinDano) { d = 0; emitir('inmune', { a: t.uid, texto: 'Inmune' }); }
    // pasiva "absorbeCriticos": un aliado de t recibe el 100% de un golpe crítico en su lugar, con su propia Armadura, y gana un bono permanente
    const abs = critico && t.lado !== a.lado && aliadosDe(t).find(x => x !== t && !x.muerto && x.pasiva?.absorbeCriticos && !conControl(x));
    if (abs && d > 0) {
      let d2 = dAntesArmadura * (1 - Math.min(Math.max(0, stats(abs).armor - ignora), TOPES.armor)) * (1 - reduccion(abs, 'golpe'));
      if (get(abs, 'weaken')) d2 *= 1 + DEBUFFS.debilitar;
      d = 0;
      const r2 = repartir(abs, d2, sa.pen);
      emitir('danoEfecto', { de: a.uid, a: abs.uid, dano: r2.aHp, escudo: r2.aEsc, color: 0x60a5fa }, abs);
      emitir('bonoVisible', { a: abs.uid, texto: `🛡️ Protege a ${t.nombre}` }, abs);
      recibioDano(abs, r2.aHp + r2.aEsc, a);
      if (r2.aEsc > 0) perdioEscudo(abs);
      if (abs.hp <= 0) morir(abs, a);
      else for (const [stat, pct] of Object.entries(abs.pasiva.absorbeCriticos.bono || {})) ejecutarAccion(abs, { tipo: 'bonoPermanente', stat, pct, a: 'propio' }, {});
    }
    // pasiva "protector": un aliado de t recibe en su lugar un % del golpe (con su propia Armadura y reducciones)
    const prot = t.lado !== a.lado && aliadosDe(t).find(x => x !== t && x.pasiva?.protector && !conControl(x));
    if (prot && d > 0) {
      const pr = prot.pasiva.protector, parte = d * pr.pct;
      d -= parte;
      let d2 = parte * (1 - Math.min(stats(prot).armor, TOPES.armor)) * (1 - reduccion(prot, 'golpe'));
      const r2 = repartir(prot, d2, sa.pen);
      emitir('danoEfecto', { de: a.uid, a: prot.uid, dano: r2.aHp, escudo: r2.aEsc, color: 0xfacc15 }, prot);
      recibioDano(prot, r2.aHp + r2.aEsc, a);
      if (r2.aEsc > 0) perdioEscudo(prot);
      if (pr.cargas && !prot.muerto) ganarCargas(prot, 1, pr.cargas.max, pr.cargas.efecto);
      if (prot.hp <= 0) morir(prot, a);
    }
    const hpAntesGolpe = t.hp;
    const { aHp, aEsc } = repartir(t, d, mov.ignoraEscudo ? 1 : sa.pen);   // ignoraEscudo: el golpe pasa por encima del Escudo y no lo gasta
    if (aHp > 0) t.perdidoGolpesRonda = (t.perdidoGolpesRonda || 0) + aHp;   // reliquia "recuperaGolpes"
    if (ctx.acum) ctx.acum.dano += aHp + aEsc;
    const des = get(t, 'wear');                // Desgaste: cada golpe recibido (no bloqueado) quita 5 puntos más de Armadura
    if (des && des.valor < DEBUFFS.desgasteMax) des.valor = Math.min(DEBUFFS.desgasteMax, des.valor + DEBUFFS.desgaste);
    const robo = a.pasiva?.roboVida;          // robo de vida: % del daño causado (incluye lo absorbido por escudos)
    if (robo && !a.muerto && (get(a, 'solarBurn') || (a.hp < maxHp(a) && puedeCurarse(a)))) curar(a, a, (aHp + aEsc) * robo);
    emitir('golpe', { de: a.uid, a: t.uid, dano: aHp, escudo: aEsc, critico, quiebre, color: mov.color, fuente: ctx.fuente, multi: (mov.golpes || 1) > 1 }, t);
    recibioDano(t, aHp + aEsc, a);
    for (const e of a.estados) if (e.alGolpear && t.lado !== a.lado && !t.muerto && !a.muerto) ejecutarAccion(a, e.alGolpear, { objetivo: t });   // marca con "alGolpear"
    const ce = a.pasiva?.cargaEnemigo;        // pasiva "cargaEnemigo": cada golpe deja 1 carga de su marca en el enemigo; al máximo, alMax y se reinicia
    if (ce && t.lado !== a.lado && !t.muerto && !a.muerto && !mov.bonoPorMarca?.consume) {
      let k = t.estados.find(e => e.id === ce.marca && e.fuente === a.uid);
      if (!k) { k = { id: ce.marca, valor: 0, fuente: a.uid }; t.estados.push(k); }
      k.valor++;
      if (k.valor >= ce.max) {
        quitar(t, k);
        emitir('bonoVisible', { a: t.uid, texto: ce.texto || '¡Sobrecarga!' }, t);
        for (const acc of [].concat(ce.alMax)) ejecutarAccion(a, acc, { objetivo: t, ejecutor: a });   // alMax: una acción o una lista (cada una con su destino)
      } else emitir('actualizar', {}, t);
    }
    const cm = a.pasiva?.consumeMarca;          // pasiva "consumeMarca": golpear a quien tiene SU marca (puesta en otro movimiento) la consume
    const mk = cm && t.lado !== a.lado && t.estados.find(e => e.id === cm.marca && e.fuente === a.uid && e.movId !== movId);
    if (mk && !a.muerto) {
      quitar(t, mk);
      emitir('bonoVisible', { a: t.uid, texto: `${EFECTOS[cm.marca].icono} ¡${cm.texto || 'Marca consumida'}!` }, t);
      if (cm.alConsumir) ejecutarAccion(a, cm.alConsumir, { objetivo: a });
      if (a.turnoMarcaRonda !== S.ronda) { a.turnoMarcaRonda = S.ronda; a.turnosMarca = 0; }
      if (cm.turnoExtra && a.turnosMarca < (cm.maxPorRonda ?? 1)) { a.turnosMarca++; ejecutarAccion(a, { tipo: 'turnoExtra', a: 'propio' }, {}); }   // maxPorRonda: turnos extra por ronda
    }
    if (critico && t.lado !== a.lado && t.hp > 0 && t.sellado && t.pasiva.sello.romper.recibeCritico) romperSello(t);
    if (critico && t.lado !== a.lado && t.hp > 0) for (const l of lideresDe(t)) if (l.lider?.alRecibirCritico) ejecutarAccion(l, l.lider.alRecibirCritico, { objetivo: t });   // líder: p. ej. Conocer el Dolor
    // pasiva "cargasAlRecibirGolpe": cada golpe de un enemigo le da cargas (el doble si su Provocación lo indica); con Control no
    const cg = t.pasiva?.cargasAlRecibirGolpe;
    if (cg && !t.muerto && t.lado !== a.lado && !conControl(t)) ganarCargas(t, get(t, 'taunt')?.cargasX || 1, cg.max);
    pasivas(a, 'alGolpear', { objetivo: t });          // gatillo "cada vez que golpea" (filtro opcional: el objetivo tiene X)
    // líder "cooldownAlGolpear": cuando un aliado golpea con un movimiento de un objetivo o de golpes al azar (no de área ni invocaciones),
    // prob de +cantidad turnos de cooldown a uno de esos movimientos del golpeado (una tirada por movimiento y objetivo)
    if (t.lado !== a.lado && !t.muerto && mov.objetivo !== 'todosEnemigos' && CATEGORIAS.includes(mov.categoria)) for (const l of lideresDe(a)) {
      const cl = l.lider?.cooldownAlGolpear, k = `${movId}:${l.uid}`;
      if (!cl || t.cdLiderMov === k) continue;
      t.cdLiderMov = k;
      if (rng() < cl.prob) ejecutarAccion(l, { tipo: 'sumarCooldown', cantidad: cl.cantidad || 1, categorias: cl.categorias, a: 'objetivo' }, { objetivo: t });
    }
    // líder "efectoAlGolpear { id, prob }": cada movimiento de un aliado (de campeón, también de área) tiene prob de aplicar ese debuff a
    // cada enemigo que golpea (una tirada por movimiento y objetivo; luego tira Puntería). P. ej. Padmé: 10% de Confusión
    if (t.lado !== a.lado && !t.muerto && CATEGORIAS.includes(mov.categoria)) for (const l of lideresDe(a)) {
      const ea = l.lider?.efectoAlGolpear, k = `${movId}:${l.uid}`;
      if (!ea || t.efLiderMov === k) continue;
      t.efLiderMov = k;
      if (rng() < ea.prob) intentarEfecto(a, t, { id: ea.id, ...(ea.dur ? { dur: ea.dur } : {}) });
    }
    if (t.lado !== a.lado && aHp + aEsc > 0) pasivas(t, 'alRecibirGolpe', { atacante: a, recibido: aHp + aEsc });   // p. ej. Doom
    if (aEsc > 0) perdioEscudo(t);
    if (t.hp <= 0) {
      morir(t, a);
      // "sobrante": el daño que excedió al matar pasa a otro enemigo al azar (ya mitigado; sin crítico; una sola vez)
      const exceso = aHp - hpAntesGolpe, otros = mov.sobrante && t.muerto && t.lado !== a.lado   // sobrante { contra }: solo a enemigos con alguno de esos efectos
        ? enemigosDe(a).filter(x => !mov.sobrante.contra || mov.sobrante.contra.some(id => get(x, id))) : [];
      if (exceso > 0 && otros.length && !a.muerto) {
        const d2 = rng.elegir(otros);
        emitir('golpeExtra', { id: a.uid, a: d2.uid });
        danoEfecto(a, d2, exceso, mov.color, { sinArmadura: true });
      }
    }
    if (get(t, 'mirror') && t.lado !== a.lado && !a.muerto && aHp + aEsc > 0)   // Reflejar: devuelve parte del golpe (daño por efecto, no es golpe; ignora Armadura)
      danoEfecto(t, a, (aHp + aEsc) * BUFFS.espejismo, 0x67e8f9, { sinArmadura: true });
    const aura = get(t, 'fireAura');
    if (aura && !t.muerto && !a.muerto && t.lado !== a.lado) {
      emitir('auraFuego', { a: t.uid, de: a.uid });
      intentarEfecto(t, a, { id: 'burn', valor: .05, dur: 1, prob: PUNTERIA.auraFuego });
    }
    if (get(t, 'infect') && !t.muerto && !a.muerto && t.lado !== a.lado) {   // Infectar: quien lo golpea recibe Veneno sin tirada
      emitir('bonoVisible', { a: a.uid, texto: '🦠 ¡Infectado!' }, a);
      intentarEfecto(t, a, { id: 'poison', irresistible: true });
    }
    if (get(t, 'frostAura') && !t.muerto && !a.muerto && t.lado !== a.lado) {
      emitir('auraGelida', { a: t.uid, de: a.uid });
      intentarEfecto(t, a, { id: 'freeze', prob: PUNTERIA.auraGelida });
    }
    if (critico) {
      const c = { objetivo: t, dano: aHp + aEsc };
      for (const ef of mov.efectos || []) if (ef.cuando === 'critico') ejecutarAccion(a, ef.accion, c);
      pasivas(a, 'alAcertarCritico', c);
    }
    if (!t.muerto) {
      const bl = get(t, 'bleed');
      if (bl) danoDoT(t, bl.valor, 'bleed', fuentesDe([bl]));
      const hm = get(t, 'hemo');
      if (hm && !t.muerto) {
        danoDoT(t, hm.valor, 'hemo', fuentesDe([hm]));
        hm.valor += DOT.hemorragiaCrece * (t.barra?.creceHemo ?? 1);   // Jefe de Raid: crece más lento (su barra no se acaba en una pelea)
        emitir('actualizar', {}, t);
      }
    }
    // gatillo "al romperse una capa de hielo" de un ENEMIGO del dueño de la pasiva (solo por golpes)
    if (quiebre) for (const p of P) if (!p.muerto && p.lado !== t.lado && p.pasiva?.gatillo === 'alRomperCapa')
      reacciones.push(() => pasivas(p, 'alRomperCapa', { objetivo: t, rompio: a }));
    return critico;
  }

  // Daño por EFECTO: aplica Armadura y Escudo; no se bloquea, no es crítico y NO cuenta como golpe.
  function danoEfecto(a, t, cantidad, color, { sinArmadura = false } = {}) {
    if (t.muerto || cantidad <= 0) return;
    let d = cantidad;
    if (get(a, 'fear')) d *= CONTROL.miedoDano;
    if (!sinArmadura) d *= 1 - Math.min(stats(t).armor, TOPES.armor);
    if (get(t, 'weaken')) d *= 1 + DEBUFFS.debilitar;
    if (get(t, 'expuesto')) d *= 1 + DEBUFFS.expuesto;
    d *= 1 - reduccion(t, 'efecto');
    const { aHp, aEsc } = repartir(t, d, stats(a).pen);
    emitir('danoEfecto', { de: a.uid, a: t.uid, dano: aHp, escudo: aEsc, color }, t);
    recibioDano(t, aHp + aEsc, a);
    if (aEsc > 0) perdioEscudo(t);
    if (t.hp <= 0) morir(t, a);
  }

  // Gatillo "cuando un aliado (o uno mismo) pierde Escudo"
  function perdioEscudo(t) {
    for (const p of aliadosDe(t)) pasivas(p, 'alPerderEscudo', { objetivo: t });
  }

  // Daño DoT: % del HP máx.; ignora Armadura, Escudo y Bloqueo.
  function danoDoT(t, valor, tipo, fuente = null) {
    if (t.muerto) return;
    const ag = (tipo === 'poison' || tipo === 'bleed' || tipo === 'hemo') && get(t, 'aguja');   // Agujas Escarlata: +3% por aguja
    const db = t.pasiva?.debilidadA;                        // pasiva "debilidadA": recibe +pct de daño de esos DoT (p. ej. Venom: fuego)
    const debil = db && [].concat(db.efecto).includes(tipo) ? 1 + db.pct : 1;
    const aura = P.reduce((m, x) => m * (x.lado !== t.lado && !x.muerto && x.pasiva?.auraDoT ? 1 + x.pasiva.auraDoT : 1), 1);   // pasiva "auraDoT": los DoT de su equipo hacen +X% (p. ej. Trunks)
    if (intocable(t)) return;
    const d = valor * hpPorcentual(t) * (1 - reduccion(t, 'dot')) * (ag ? 1 + ag.valor * DEBUFFS.aguja : 1) * debil * aura;
    t.hp -= d;
    emitir('dot', { a: t.uid, tipo, dano: d }, t);
    recibioDano(t, d, fuente);
    if (t.hp <= 0) morir(t);
    for (const p of P) pasivas(p, 'alDanoDoT', { objetivo: t, tipo, dano: d });
    // líder "acumulaPorDoT": cada daño de ese DoT a un enemigo suma al bono del equipo (sin tope; se pierde si el líder muere)
    for (const l of P) { const ac = l.lider?.acumulaPorDoT;
      if (ac && l.esLider && !l.muerto && t.lado !== l.lado && ac.tipo === tipo) l.acumLider = (l.acumLider || 0) + ac.valor; }
    // líder "alDanoDoT { tipos, accion }": cada vez que uno de esos DoT daña a un enemigo (lo aplicara quien lo aplicara), el líder ejecuta la acción (p. ej. Ragnar)
    for (const l of P) if (l.lider?.alDanoDoT && l.esLider && !l.muerto && t.lado !== l.lado && l.lider.alDanoDoT.tipos.includes(tipo)) ejecutarAccion(l, l.lider.alDanoDoT.accion, { objetivo: t });
  }

  // Robar HP: ignora Armadura y Escudo, no le afectan reducciones; cura al ladrón (lo que exceda su HP máx. se pierde).
  function robarHP(a, t, pct) {
    if (t.muerto || a.muerto || intocable(t)) return;
    const d = pct * hpPorcentual(t);
    t.hp -= d;
    emitir('robo', { de: a.uid, a: t.uid, cantidad: d }, t);
    recibioDano(t, d, a);
    if (t.hp <= 0) morir(t, a);
    curar(a, a, d, true);
  }

  const puedeCurarse = t => !get(t, 'plague') && !get(t, 'blackPlague') && !get(t, 'solarBurn');
  let repartiendoCuracion = false;
  function curar(a, t, cantidad, silencioso = false) {
    if (t.muerto) return;
    if (get(t, 'solarBurn')) { curacionEnemiga(t); danoSolar(t, cantidad); return; }      // Quemadura Solar: la curación hace daño (gana a la Peste)
    if (!puedeCurarse(t)) { emitir('sinEfecto', { a: t.uid, texto: '🦠 No puede curarse' }); return; }
    if (get(t, 'auraLuz')) cantidad *= BUFFS.auraLuz;               // después de la Quemadura Solar: el Aura no duplica ese daño
    const real = Math.max(0, Math.min(cantidad, maxHp(t) - t.hp));
    if (real > 0) curacionEnemiga(t);
    t.hp += real;
    a.est.curacion += real;                                         // solo lo que realmente sanó
    emitir('curacion', { de: a.uid, a: t.uid, cantidad: real, robo: silencioso }, t);
    if (real > 0) for (const p of aliadosDe(t)) if (p !== t) pasivas(p, 'alCurarAliado', { objetivo: t, curacion: real });
    if (real > 0 && a.lado === t.lado) for (const l of lideresDe(t)) {   // líder "alCurar { prob, efecto, dur }": las curaciones de su equipo pueden dar ese buff (p. ej. Cruzada Argenta)
      const lc = l.lider?.alCurar;
      if (lc && !t.muerto && rng() < lc.prob) aplicarEfecto(l, t, { id: lc.efecto, dur: lc.dur });
    }
    const dc = a.pasiva?.danoPorCuracion;                           // pasiva "danoPorCuracion": lo que sanó de verdad hiere a los enemigos (p. ej. Nezuko)
    if (dc && real > 0 && !a.muerto) {
      const previo = repartiendoCuracion; repartiendoCuracion = true;
      repartirDano(a, real * dc.pct, 10, 0xf472b6);
      repartiendoCuracion = previo;
    }
  }
  // un total de daño por efecto, en N paquetes que caen al azar sobre enemigos (reparto desigual)
  function repartirDano(a, total, n, color) {
    const porEnemigo = new Map();
    for (let i = 0; i < n; i++) { const e = rng.elegir(enemigosDe(a)); if (e) porEnemigo.set(e, (porEnemigo.get(e) || 0) + total / n); }
    for (const [e, d] of porEnemigo) danoEfecto(a, e, d, color);
  }

  // pasiva "bonoPorCuracionEnemiga": cada curación que recibe un enemigo (también la que la Quemadura Solar vuelve daño)
  // le da un bono permanente, con tope (p. ej. Dragón de la Ira de Meliodas: +1% de Daño, hasta +50%)
  function curacionEnemiga(t) {
    for (const p of enemigosDe(t)) {
      const bc = p.pasiva?.bonoPorCuracionEnemiga;
      if (!bc) continue;
      const actual = p.permanente[bc.stat] || 0;
      if (actual < bc.tope - 1e-9) p.permanente[bc.stat] = Math.min(bc.tope, actual + bc.pct);
    }
  }

  // Quemadura Solar: el monto COMPLETO de la curación se vuelve daño. Ignora Armadura y Escudo, no se bloquea ni es crítico,
  // le afectan las reducciones de DoT y nadie recibe crédito si mata.
  function danoSolar(t, cantidad) {
    const d = cantidad * (1 - reduccion(t, 'dot'));
    if (d <= 0 || intocable(t)) return;
    t.hp -= d;
    emitir('dot', { a: t.uid, tipo: 'solarBurn', dano: d }, t);
    recibioDano(t, d, fuentesDe([get(t, 'solarBurn')].filter(Boolean)));
    if (t.hp <= 0) morir(t);
    // líder "curaPorQuemaduraSolar": ese daño cura a su equipo, repartido entre los vivos (sin cadenas de Quemadura Solar)
    if (!S.curaSolar) for (const l of P) if (l.lider?.curaPorQuemaduraSolar && l.esLider && !l.muerto && l.lado !== t.lado) {
      const al = aliadosDe(l); if (!al.length) continue;
      S.curaSolar = true;
      for (const x of al) curar(l, x, d / al.length);
      S.curaSolar = false;
    }
  }

  function morir(t, asesino = null, forzado = false) {
    if (t.muerto) return;
    const re = !forzado && t.estados.find(e => e.inmortalMientras && !porUid(e.inmortalMientras)?.muerto);   // marca "inmortal mientras X viva" (p. ej. Edo Tensei)
    if (re) {
      t.hp = 1;
      emitir('bonoVisible', { a: t.uid, texto: re.textoInmortal || '¡No puede morir!' }, t);
      emitir('actualizar', {}, t);
      return;
    }
    if (!forzado && get(t, 'zona')?.zona?.inmortal) {             // zona "inmortal": mientras dure, su portador no baja de 1 HP
      t.hp = 1;
      emitir('bonoVisible', { a: t.uid, texto: get(t, 'zona').zona.textoInmortal || '¡No puede caer!' }, t);
      emitir('actualizar', {}, t);
      return;
    }
    const ua = t.pasiva?.ultimoAliento;               // la primera vez que muere: queda con 1 HP (y puede transformarse)
    if (ua && !t.usoUltimoAliento && !forzado) {
      t.usoUltimoAliento = true; t.hp = Math.max(1, (ua.hp || 0) * maxHp(t));   // hp: % de su HP máx. con el que queda (1 HP si no se indica)
      emitir('pasiva', { id: t.uid, nombre: t.pasiva.nombre });
      emitir('actualizar', {}, t);
      if (ua.transformar && t.transformacion && !t.forma) reacciones.push(() => { if (!t.muerto && !t.forma) transformar(t); });
      return;
    }
    const bombas = todos(t, 'bomb');
    const invocaciones = todos(t, 'summon').length;
    if (t.ultimoDanoDe && t.ultimoDanoDe.lado !== t.lado) t.ultimoDanoDe.est.elim++;   // la eliminación es de quien hizo el último daño
    const teniaAlMorir = new Set(t.estados.map(e => e.id));
    const rivalDe = P.filter(v => v.lado !== t.lado && !v.muerto && v.pasiva?.rival && esRival(v, t));
    if (t.convertido) t.noRevivir = true;            // esclavo de Frostmourne: si cae, queda muerto para siempre
    if (t.forma?.hastaMorir) revertir(t);            // forma "hastaMorir": al caer vuelve a su forma base (p. ej. Dark Wukong → Wukong)
    t.muerto = true; t.hp = 0; t.escudo = 0; t.estados = [];
    emitir('muerte', { a: t.uid, invocaciones, lider: t.esLider && !!t.lider }, t);
    // pasiva "revivirSiMuereAliado { hp, turnoExtra }": si está muerto y cae un aliado, vuelve al instante (sin límite; también si era el último vivo). P. ej. Ragnar
    if (!t.convertido) for (const x of P) {
      const ra = x.pasiva?.revivirSiMuereAliado;
      if (!ra || x === t || x.lado !== t.lado || !x.muerto || x.noRevivir) continue;
      revivir(x, ra.hp);
      if (x.muerto) continue;
      emitir('pasiva', { id: x.uid, nombre: x.pasiva.nombre });
      if (ra.turnoExtra) ejecutarAccion(x, { tipo: 'turnoExtra', a: 'propio' }, {});
    }
    // gatillo "alQuedarSolo": si con esta muerte cayeron todos sus aliados y él sigue vivo (una vez por partida). Va como reacción,
    // dentro de la acción en curso (nunca después de calcular el turno siguiente)
    for (const x of P) if (x.lado === t.lado && x !== t && !x.muerto && !x.quedoSolo && x.pasiva
      && [x.pasiva, ...(x.pasiva.tambien || [])].some(g => g.gatillo === 'alQuedarSolo') && P.every(y => y.lado !== x.lado || y === x || y.muerto)) {
      x.quedoSolo = true;
      reacciones.push(() => { if (!x.muerto && enemigosDe(x).length) pasivas(x, 'alQuedarSolo', { objetivo: x }); });
    }
    // pasiva "sucesorDe": si cae el líder indicado de su equipo, ese aliado surge como nuevo líder (p. ej. Obito tras Pain)
    if (t.esLider && t.lider) {
      const s = aliadosDe(t).find(x => x !== t && !x.muerto && x.lider && x.pasiva?.sucesorDe?.id === t.id);
      if (s) { t.esLider = false; reacciones.push(() => surgirLider(s, t)); }
    }
    if ((t.esLider && t.lider) || t.pasiva?.bonoPorAliadosQueAplican) for (const x of aliadosDe(t)) if (!x.barra && x.hp > maxHp(x)) { x.hp = maxHp(x); emitir('actualizar', {}, x); }
    const rv = t.pasiva?.revivir;                      // pasiva "revivir": vuelve tras N turnos (de cualquiera), una vez por partida
    const rr = !t.revivioReliquia && pasivasDeReliquia(t).find(m => m.revivir);   // reliquia "revivir" (p. ej. Anillo del Tiempo)
    if (rr) { t.reviveRonda = S.ronda + 1; t.reviveRelHp = rr.revivir.hp ?? 1; emitir('extension', { a: t.uid, texto: '⏳ Revivirá al final de la próxima ronda' }, t); }
    if (rv && (rv.ilimitado || !t.revivio) && !t.noRevivir) {
      t.revivio = true;
      if (rv.rondaSiguiente) { t.revivePasivaRonda = S.ronda + 1; emitir('extension', { a: t.uid, texto: '🐒 Revivirá al final de la próxima ronda' }, t); }   // p. ej. Wukong
      else { t.reviveEn = rv.turnos + (S.actual ? 1 : 0); emitir('extension', { a: t.uid, texto: `🐒 Revivirá en ${rv.turnos} turnos` }, t); }
    }
    for (const b of bombas.slice(0, cupoDetonacion(t))) explotarBomba(t, b, true);
    if (asesino && asesino.lado !== t.lado) pasivas(asesino, 'alEliminar', { objetivo: t });
    for (const v of rivalDe) {
      const b = v.pasiva.rival.alMorirRival || 0;
      if (b) { v.permanente.dmgPct = (v.permanente.dmgPct || 0) + b; emitir('bonoVisible', { a: v.uid, texto: `+${Math.round(b * 100)}% Daño permanente` }, v); }
      elegirRival(v);
    }
    for (const p of P.filter(x => x.lado !== t.lado && !x.muerto)) pasivas(p, 'alMorirEnemigo', { objetivo: t, teniaAlMorir });
    for (const p of aliadosDe(t)) pasivas(p, 'alMorirAliado', { objetivo: t });   // p. ej. Almas Atadas de Gul'dan
    for (const l of aliadosDe(t).filter(x => x.esLider && x.lider?.alMorirAliado)) ejecutarAccion(l, l.lider.alMorirAliado, { objetivo: t });   // líder: p. ej. Señor Supremo de Apokolips
    for (const p of aliadosDe(t)) if (p.sellado && p.pasiva.sello.romper.muereAliado) romperSello(p);
    const solo = aliadosDe(t);                        // pasiva "intocable": si cae el último de sus aliados, muere al instante
    if (solo.length === 1 && solo[0].pasiva?.intocable) morir(solo[0]);
    for (const l of P.filter(x => x.lado !== t.lado && x.esLider && !x.muerto && x.lider?.alMorirEnemigo)) ejecutarAccion(l, l.lider.alMorirEnemigo, { objetivo: t });   // líder: p. ej. Tesoro del Rey
  }

  // Sucesión de liderazgo: el sucesor pasa a ser el líder (su habilidad de líder se activa) y ejecuta sus acciones "alSurgir"
  function surgirLider(s, viejo) {
    if (s.muerto || P.some(x => x.lado === s.lado && x.esLider && !x.muerto)) return;
    const su = s.pasiva.sucesorDe;
    s.esLider = true;
    emitir('nuevoLider', { id: s.uid, de: viejo.uid, nombre: s.lider.nombre, texto: su.texto || `👑 ${s.nombre} toma el mando` }, s);
    for (const acc of su.alSurgir || []) ejecutarAccion(s, acc, {});
    emitir('actualizar', {}, ...aliadosDe(s));
  }

  function explotarBomba(t, b, soloSalpicadura) {
    const d = b.valor * hpPorcentual(t) * (S.factorBombas || 1);     // movimiento "potenciaBombas": las que estallan durante él hacen ×factor
    let total = 0;
    if (S.detonaciones) S.detonaciones.set(t, (S.detonaciones.get(t) || 0) + 1);
    emitir('explosion', { a: t.uid, soloSalpicadura });
    if (!soloSalpicadura && !t.muerto && !intocable(t)) {
      const real = d * (1 - reduccion(t, 'dot'));
      total += real;
      t.hp -= real;
      emitir('dot', { a: t.uid, tipo: 'bomb', dano: real }, t);
      recibioDano(t, real, porUid(b.fuente));
      if (t.hp <= 0) morir(t);
    }
    for (const x of aliadosDe(t)) {
      if (x === t || intocable(x)) continue;
      const s = d * DOT.salpicaduraBomba * (1 - reduccion(x, 'dot'));
      total += s;
      x.hp -= s;
      emitir('salpicadura', { a: x.uid, dano: s }, x);
      recibioDano(x, s, porUid(b.fuente));
      if (x.hp <= 0) morir(x);
    }
    // líder "escudoPorBomba { pct, dur }": cada Bomba que estalla en un enemigo da a todos los aliados vivos un Escudo de pct × HP máx. del líder
    for (const l of P) if (l.lider?.escudoPorBomba && l.esLider && !l.muerto && l.lado !== t.lado)
      for (const x of aliadosDe(l)) darEscudo(l, x, maxHp(l) * l.lider.escudoPorBomba.pct, l.lider.escudoPorBomba.dur ?? 1);
  }

  // ================================================================ efectos (buffs / debuffs)
  function intentarEfecto(a, t, acc) {
    const def = EFECTOS[acc.id];
    if (t.muerto) return;
    if (def.tipo === 'buff') {                                           // los buffs a aliados no tiran Puntería; solo su probabilidad, si la ficha la indica
      if (acc.prob == null || rng() < acc.prob) aplicarEfecto(a, t, acc);
      return;
    }
    let prob = acc.prob;
    if (acc.probSiMasRapido != null && stats(t).spd > stats(a).spd) prob = acc.probSiMasRapido;
    if (acc.probSiConBuff != null && tieneBuff(t)) prob = acc.probSiConBuff;            // p. ej. ¡Te tengo!: 50% si tiene algún buff   // p. ej. Deep Freeze: 100% contra los más rápidos
    const psp = acc.probSiPropioTiene;                                   // otra probabilidad si quien lo aplica tiene ese efecto (p. ej. Loki con Desgaste: la mitad)
    if (psp && get(a, psp.efecto)) prob = (prob ?? 1) * psp.factor;
    if (prob != null && rng() >= prob) return;                          // 1) probabilidad del movimiento (por defecto 100%): si falla, ni lo intenta
    const sa = stats(a), st = stats(t);                                  // 2) Puntería vs Resistencia
    const irresistible = acc.irresistible || (acc.irresistibleSi && get(t, acc.irresistibleSi))   // irresistible: siempre entra
      || (a.pasiva?.seguroVsLentos && stats(t).spd < stats(a).spd);                            // pasiva: siempre entra contra los más lentos   // p. ej. Miedo de Loki contra envenenados
    if (!irresistible && rng() >= probAplicar(sa.acc, st.res)) { emitir('resistido', { a: t.uid, id: acc.id }); return; }
    aplicarEfecto(a, t, acc);
  }

  // Escudo (buff 'shield'): si ya tiene uno, la cantidad se SUMA y conserva la duración que le quedaba (no se renueva);
  // si no, entra con la duración `dur`. Bloquear Buffs lo impide. La cantidad nunca depende del daño hecho o recibido.
  function darEscudo(a, t, c, dur = 1) {
    if (c <= 0 || t.muerto) return;
    if (get(t, 'blockBuffs')) { emitir('sinEfecto', { a: t.uid, texto: '🚫 Buffs bloqueados' }); return; }
    const e = get(t, 'shield');
    if (e) e.valor += c;
    else {
      t.estados.push({ id: 'shield', valor: c, dur, fuente: a.uid });
      if (S.actuaron.has(t) || S.actual === t) get(t, 'shield').nuevo = true;   // ya actuó: su duración empieza a contar desde la siguiente ronda
      for (const p of enemigosDe(t)) { const cb = p.pasiva?.cargasPorBuffEnemigo; if (cb) ganarCargas(p, 1, cb.max, cb.efecto); }
    }
    a.est.escudo += c;
    emitir('escudo', { de: a.uid, a: t.uid, cantidad: c }, t);
  }

  function aplicarEfecto(a, t, acc) {
    // Protección contra el bloqueo infinito: aplica a CUALQUIER vía (movimientos, pasivas, efectos garantizados)
    // Congelación contra inmunidad al Control: entra SIN hielo (nunca pierde el turno), solo baja la Velocidad.
    // La inmunidad específica a Congelación (pasiva o reliquia) o a todos los debuffs sí la bloquea.
    let sinHielo = false;
    if (t.inmune && (CONTROL.pierdeTurno.includes(acc.id) || acc.id === 'silence')) {
      if (acc.id === 'freeze') sinHielo = true;
      else { emitir('inmune', { a: t.uid }); return; }
    }
    for (const m of pasivasDeReliquia(t)) if (m.inmuneA?.includes(acc.id)) { emitir('inmune', { a: t.uid, texto: `Inmune a ${EFECTOS[acc.id].nombre}` }); return; }   // reliquia (p. ej. Escudo Hyliano)
    const inm = t.pasiva?.inmuneA;
    if (inm && (inm.includes(acc.id) || EFECTOS[acc.id].tags.some(tag => inm.includes(tag)) || (inm.includes('debuff') && EFECTOS[acc.id].tipo === 'debuff'))) {
      if (acc.id === 'freeze' && !inm.includes('freeze') && !inm.includes('debuff')) sinHielo = true;   // solo inmune al Control
      else { emitir('inmune', { a: t.uid, texto: `Inmune a ${EFECTOS[acc.id].nombre}` }); return; }
    }
    const sa = stats(a);
    const def = EFECTOS[acc.id];
    if (def.tipo === 'debuff' && (inmuneCon(t) || (S.movActual && inmuneMov(t, S.movActual.mov, S.movActual.a)))) { emitir('inmune', { a: t.uid, texto: 'Inmune' }); return; }
    if (def.tipo === 'buff' && get(t, 'blockBuffs')) { emitir('sinEfecto', { a: t.uid, texto: '🚫 Buffs bloqueados' }); return; }
    let texto = def.nombre, id = acc.id;
    const antes = new Set(t.estados);
    switch (acc.id) {
      case 'burn': {
        const v = acc.valorFinal ?? DOT.quemadura(acc.valor ?? .10, sa.dot);   // valorFinal: copia exacta (Propagar)
        const e = get(t, 'burn');
        if (e) {
          const debil = v < e.valor;              // "débil" = menor % final que la Quemadura activa
          if (!debil) e.fuente = a.uid;           // la Quemadura es de quien aplicó la más fuerte
          const f = Math.max(e.valor, v), d = Math.min(e.valor, v); e.valor = f + d * DOT.quemaduraSuma;
          if (!(debil && acc.noRenueva)) e.dur = Math.max(e.dur, acc.dur ?? 2);   // noRenueva: la débil no alarga la duración
          if (acc.inextinguible) e.inextinguible = true;
        }
        else t.estados.push({ id: 'burn', valor: v, dur: acc.dur ?? 2, fuente: a.uid, ...(acc.inextinguible ? { inextinguible: true } : {}) });
        texto = `${get(t, 'burn').inextinguible ? '⚫🔥 Amaterasu' : '🔥 Quemadura'} ${Math.round(get(t, 'burn').valor * 1000) / 10}%`;
        break;
      }
      case 'poison': {
        const v = acc.valorFinal ?? DOT.veneno(sa.dot), pila = todos(t, 'poison');
        const maxV = Math.max(DOT.maxVeneno, ...aliadosDe(a).map(x => x.pasiva?.venenoMax || 0));   // pasiva "venenoMax": los Venenos de su equipo se acumulan hasta N
        if (pila.length < maxV) t.estados.push({ id: 'poison', valor: v, dur: acc.dur ?? DOT.durVeneno, fuente: a.uid });
        else {
          const debil = pila.reduce((x, y) => (x.valor < y.valor || (x.valor === y.valor && x.dur < y.dur)) ? x : y);
          debil.valor = Math.max(debil.valor, v); debil.dur = acc.dur ?? DOT.durVeneno; debil.tocado = true; debil.fuente = a.uid;
        }
        texto = `🧪 Veneno ×${todos(t, 'poison').length}`;
        break;
      }
      case 'bleed': {
        if (get(t, 'hemo')) { emitir('sinEfecto', { a: t.uid, texto: 'Ya tiene Hemorragia' }); return; }
        const v = acc.valorFinal ?? DOT.sangrado(sa.dot), e = get(t, 'bleed');
        if (e) {
          e.valor = Math.max(e.valor, v);
          if (rng() < DOT.hemorragiaProb) {
            quitar(t, e); t.estados.push({ id: 'hemo', valor: e.valor, fuente: a.uid });
            id = 'hemo'; texto = '¡HEMORRAGIA!';
            break;
          }
        } else t.estados.push({ id: 'bleed', valor: v, fuente: a.uid });
        texto = `🩸 Sangrado ${Math.round(get(t, 'bleed').valor * 1000) / 10}%`;
        break;
      }
      case 'bomb': {
        if (todos(t, 'bomb').length >= maxBombasDe(t)) { emitir('sinEfecto', { a: t.uid, texto: 'Máximo de bombas' }); return; }
        // pasiva "bombasPorHpFaltante { cada, pct }": +pct de daño por cada `cada` de HP que le falte al que la pone (fijo al colocarla)
        const bh = a.pasiva?.bombasPorHpFaltante, bonoHp = bh ? 1 + Math.floor((1 - Math.max(0, a.hp) / maxHp(a)) / bh.cada + 1e-9) * bh.pct : 1;
        t.estados.push({ id: 'bomb', valor: (acc.valorFinal ?? DOT.bomba(sa.dot)) * bonoHp, contador: acc.dur ?? DOT.contadorBomba, fuente: a.uid, movId: S.movEnCurso });
        texto = `💣 Bomba (${acc.dur ?? DOT.contadorBomba})`;
        break;
      }
      case 'hemo': {            // solo llega como copia (Propagar): reemplaza un Sangrado o mejora una Hemorragia
        const e = get(t, 'hemo');
        if (e) e.valor = Math.max(e.valor, acc.valorFinal ?? 0);
        else { const b = get(t, 'bleed'); if (b) quitar(t, b); t.estados.push({ id: 'hemo', valor: acc.valorFinal ?? DOT.sangrado(sa.dot), fuente: a.uid }); }
        texto = '¡HEMORRAGIA!';
        break;
      }
      case 'freeze': {          // 1 capa (−25% Vel). Congelar a quien ya está congelado = Mega (2 capas, −50%). A una Mega no le hace nada
        const e = get(t, 'freeze'), dur = acc.dur ?? CONTROL.durCongelacion;
        if (e?.mega) { emitir('sinEfecto', { a: t.uid, texto: 'Ya tiene Mega Congelación' }); return; }
        if (e) Object.assign(e, { mega: true, capas: sinHielo ? 0 : 2, dur, sinHielo });
        else t.estados.push({ id: 'freeze', mega: !!acc.mega, capas: sinHielo ? 0 : acc.capas ?? (acc.mega ? 2 : 1), dur, sinHielo });
        texto = `${get(t, 'freeze').mega ? def.mega : def.nombre}${sinHielo ? ' (sin hielo)' : ''}`;
        break;
      }
      case 'silence': {        // bloquea al azar uno de sus movimientos que NO esté en cooldown
        const e = get(t, 'silence');
        if (e) { e.dur = Math.max(e.dur, acc.dur ?? 2); texto = `🔇 ${NOMBRE_CAT[e.categoria]} silenciado`; break; }
        const listos = t.movimientos.filter(m => (t.cds[m.categoria] || 0) === 0);
        if (!listos.length) { emitir('sinEfecto', { a: t.uid, texto: 'Nada que silenciar' }); return; }
        const cat = rng.elegir(listos).categoria;
        t.estados.push({ id: 'silence', categoria: cat, dur: acc.dur ?? 2 });
        texto = `🔇 ${NOMBRE_CAT[cat]} silenciado`;
        break;
      }
      case 'escudoSagrado': {  // sin duración: bloquea los próximos 2 golpes; si ya lo tiene, vuelve a 2 (no se acumula)
        const e = get(t, 'escudoSagrado');
        if (e) e.valor = 2; else t.estados.push({ id: 'escudoSagrado', valor: 2, fuente: a.uid });
        break;
      }
      case 'wear': {           // sin duración: dura hasta que lo limpien
        if (get(t, 'wear')) { emitir('sinEfecto', { a: t.uid, texto: 'Ya tiene Desgaste' }); return; }
        t.estados.push({ id: 'wear', valor: acc.valorFinal ?? DEBUFFS.desgaste });
        break;
      }
      case 'plague': {         // Peste sobre Peste = Peste Negra
        const p1 = get(t, 'plague'), p2 = get(t, 'blackPlague'), dur = acc.dur ?? 2;
        if (p2) { p2.dur = Math.max(p2.dur, dur); id = 'blackPlague'; texto = EFECTOS.blackPlague.nombre; break; }
        if (p1) { quitar(t, p1); t.estados.push({ id: 'blackPlague', dur: Math.max(p1.dur, dur) }); id = 'blackPlague'; texto = '☠️ ¡PESTE NEGRA!'; break; }
        t.estados.push({ id: 'plague', dur });
        break;
      }
      case 'blackPlague': {    // solo llega como copia (Propagar)
        const p1 = get(t, 'plague'), p2 = get(t, 'blackPlague'), dur = acc.dur ?? 2;
        if (p2) { p2.dur = Math.max(p2.dur, dur); break; }
        if (p1) quitar(t, p1);
        t.estados.push({ id: 'blackPlague', dur });
        break;
      }
      case 'stun': case 'possess': {
        const turnos = acc.turnos ?? (acc.mega ? 2 : 1), e = get(t, acc.id);
        if (e) { e.turnos = Math.max(e.turnos, turnos); e.mega = e.mega || !!acc.mega; }
        else t.estados.push({ id: acc.id, turnos, mega: !!acc.mega });
        texto = acc.mega ? def.mega : def.nombre;
        break;
      }
      case 'confuse': case 'fear': case 'dmgUp': case 'taunt': case 'fireAura': case 'frostAura': case 'infect': case 'blockBuffs': case 'protect': case 'regen':
      case 'frenzy': case 'haste': case 'bloodlust': case 'keen': case 'weaken': case 'agotar': case 'expuesto': case 'blind': case 'stealth': case 'pierce': case 'solarBurn': case 'aoeDodge': case 'incite': case 'mirror': case 'anticipar': case 'auraLuz': case 'fortaleza': case 'esquivar': case 'megaTaunt': case 'counter': case 'assist': {
        if (acc.id === 'stealth' && get(t, 'taunt')) { emitir('sinEfecto', { a: t.uid, texto: 'Con Provocación no puede tener Sigilo' }); return; }
        if (acc.id === 'taunt' && get(t, 'stealth')) { quitar(t, get(t, 'stealth')); emitir('sigiloRoto', { a: t.uid }, t); }
        if (acc.id === 'dmgUp') acc = { ...acc, valor: BUFFS.furia };      // Furia siempre +50%
        const e = get(t, acc.id);
        if (e?.permanente) { emitir('sinEfecto', { a: t.uid, texto: `Ya tiene ${def.nombre} permanente` }); return; }
        const extra = {};                     // alTerminar: acción al terminar el efecto por duración · cargasX: multiplica cargas ganadas
        if (acc.alTerminar) { extra.alTerminar = acc.alTerminar; extra.duenoTerminar = a.uid; }
        if (acc.cargasX) extra.cargasX = acc.cargasX;
        if (e && acc.permanente) { e.permanente = true; delete e.dur; }
        else if (e) { e.dur = Math.max(e.dur, acc.dur ?? 2); if (acc.valor) e.valor = Math.max(e.valor || 0, acc.valor); if (acc.id === 'incite') e.fuente = a.uid; Object.assign(e, extra); }
        else if (acc.permanente) t.estados.push({ id: acc.id, permanente: true, valor: acc.valor, fuente: a.uid });   // permanente: sin duración, no se disipa
        else t.estados.push({ id: acc.id, dur: acc.dur ?? 2, valor: acc.valor, fuente: a.uid, ...extra });
        if (acc.id === 'dmgUp') texto = `+${Math.round((acc.valor || 0) * 100)}% Daño`;
        break;
      }
    }
    // finDeRonda: el efecto expira al final de ESTA ronda aunque el objetivo ya haya actuado (p. ej. el Sigilo del Kamui de Obito)
    if (!acc.finDeRonda && (S.actuaron.has(t) || S.actual === t)) {       // ya actuó en esta ronda: la duración empieza a contar desde la siguiente
      const tocado = acc.id === 'poison' || acc.id === 'bomb' ? t.estados.filter(e => e.id === acc.id && (!antes.has(e) || e.tocado)) : [get(t, id)];
      for (const e of tocado) if (e) e.nuevo = true;
    }
    for (const e of t.estados) delete e.tocado;
    emitir('efecto', { a: t.uid, id, texto }, t);
    if (t.lado !== a.lado) liderAlAplicar(a, t, id);
    for (const p of enemigosDe(t)) pasivas(p, 'alEnemigoRecibeEfecto', { objetivo: t, efecto: id });   // p. ej. Vader: Aturdimiento o Miedo
    if (def.tipo === 'debuff' && a !== t) reacciones.push(() => pasivas(t, 'alRecibirDebuff', { atacante: a, efecto: id }));
    if (def.tipo === 'debuff' && a.lado !== t.lado) for (const l of lideresDe(t)) if (l.lider?.alAliadoRecibeDebuff)   // líder: cuando a un aliado le entra un debuff (p. ej. Luke)
      reacciones.push(() => { if (!t.muerto && !l.muerto) ejecutarAccion(l, l.lider.alAliadoRecibeDebuff, { objetivo: t }); });
    // líder "copiarDebuffAliado": un debuff que un enemigo le pone a un aliado se copia (misma intensidad y duración) en un enemigo al azar,
    // con Tirada de Puntería del líder. Las copias no se vuelven a copiar (evita cadenas entre dos líderes).
    if (def.tipo === 'debuff' && a.lado !== t.lado && !acc.copiaLider) for (const l of lideresDe(t)) if (l.lider?.copiarDebuffAliado) {
      const e = get(t, id), pr = l.lider.copiarDebuffAliado.prob;    // prob: probabilidad de copiarlo (por defecto siempre)
      if (!e || (pr != null && rng() >= pr)) continue;
      const copia = { ...copiaDe(e), copiaLider: true };
      reacciones.push(() => {
        const d = !l.muerto && rng.elegir(enemigosDe(l));
        if (!d) return;
        emitir('bonoVisible', { a: l.uid, texto: l.lider.texto || '¡Contraataque!' }, l);
        intentarEfecto(l, d, copia);
      });
    }
    const ca = a.pasiva?.cargasAlAplicar;          // pasiva "cargasAlAplicar": gana cargas al aplicar esos debuffs a enemigos (p. ej. Saga)
    if (ca && t.lado !== a.lado && ca.efectos.includes(acc.id)) ganarCargas(a, 1, ca.max, ca.efecto);
    if (def.tipo === 'buff') for (const p of enemigosDe(t)) {      // pasiva "cargasPorBuffEnemigo": cada buff que recibe un enemigo le da 1 carga
      const cb = p.pasiva?.cargasPorBuffEnemigo;
      if (cb) ganarCargas(p, 1, cb.max, cb.efecto);
    }
  }

  // Líder con pieza "alAplicar": cada vez que su equipo acierta ese debuff en un enemigo, un aliado al azar gana un bono permanente
  function liderAlAplicar(a, t, id) {
    for (const l of lideresDe(a)) {
      const reg = l.lider?.alAplicar;
      if (!reg || reg.efecto !== id) continue;
      if (reg.accion) { ejecutarAccion(a, reg.accion, { objetivo: t }); continue; }
      const aliados = aliadosDe(l);
      if (!aliados.length) continue;
      const x = rng.elegir(aliados);
      x.permanente[reg.stat] = (x.permanente[reg.stat] || 0) + reg.valor;
      emitir('bonoOculto', { id: x.uid, texto: `+${Math.round(reg.valor * 100)}% Armadura`, lider: l.uid }, x);
    }
  }

  function limpiar(a, t, acc) {
    let deb = t.estados.filter(e => EFECTOS[e.id].tipo === 'debuff' && !e.inextinguible && (!acc.etiqueta || esDe(e, acc.etiqueta)));   // inextinguible: no se limpia
    if (acc.lista) deb = deb.filter(e => acc.lista.has(e));          // lista: debuffs ya elegidos (limpiar con "total")
    if (acc.cantidad && deb.length > acc.cantidad) deb = rng.barajar(deb).slice(0, acc.cantidad);
    t.estados = t.estados.filter(e => !deb.includes(e));
    emitir('limpieza', { de: a.uid, a: t.uid, n: deb.length }, t);
    // pasiva "devolverLimpiados": cada debuff que limpia de un aliado se lo pone (misma intensidad y duración) a un enemigo al azar,
    // con su Tirada de Puntería. Las copias no se vuelven a copiar. P. ej. Padmé (Negociaciones Hostiles)
    if (a.pasiva?.devolverLimpiados && t.lado === a.lado) for (const e of deb) reacciones.push(() => {
      const d = !a.muerto && rng.elegir(enemigosDe(a));
      if (!d) return;
      emitir('bonoVisible', { a: a.uid, texto: a.pasiva.textoDevolver || '↩️ ¡Devuelto!' }, a);
      intentarEfecto(a, d, { ...copiaDe(e), copiaLider: true });
    });
    return deb.length;
  }
  function disipar(a, t, acc) {
    const sa = stats(a), st = stats(t);
    let buf = t.estados.filter(e => EFECTOS[e.id].tipo === 'buff' && !EFECTOS[e.id].noDisipable && !e.permanente && (!acc.etiqueta || esDe(e, acc.etiqueta)));
    if (acc.cantidad && buf.length > acc.cantidad) buf = rng.barajar(buf).slice(0, acc.cantidad);
    let n = 0;
    for (const b of buf) if (acc.sinTirada || rng() < probAplicar(sa.acc, st.res)) { quitar(t, b); n++; }   // sinTirada: quita sin tirar Puntería
    emitir('disipar', { de: a.uid, a: t.uid, n }, t);
    return n;
  }

  // ================================================================ acciones universales
  function objetivosAccion(a, spec, ctx) {
    if (!spec || spec === 'objetivo') return ctx.objetivo ? [ctx.objetivo] : [];
    if (spec === 'propio') return [a];
    if (spec === 'ultimoAtacante') { const u = a.ultimoDanoDe; if (u && !u.muerto && u.lado !== a.lado) return [u]; const l = enemigosDe(a); return l.length ? [rng.elegir(l)] : []; }
    if (spec === 'atacante') return ctx.atacante && !ctx.atacante.muerto ? [ctx.atacante] : [];
    if (spec === 'todosEnemigos') return ctx.esMovimiento ? sinEsquiva(enemigosDe(a)) : enemigosDe(a);
    if (spec === 'otrosAliados') return aliadosDe(a).filter(x => x !== a);
    if (spec.otrosAliadosAzar) return rng.barajar(aliadosDe(a).filter(x => x !== a)).slice(0, spec.otrosAliadosAzar);
    if (spec.enemigoAzarSinMega) { const l = enemigosDe(a).filter(x => !get(x, spec.enemigoAzarSinMega)?.mega); return spec.cantidad ? rng.barajar(l).slice(0, spec.cantidad) : l.length ? [rng.elegir(l)] : []; }   // p. ej. Over de Obi-Wan; cantidad: hasta N distintos (Dark Wukong)
    if (spec.aliadoAzarSin) { const l = aliadosDe(a).filter(x => !get(x, spec.aliadoAzarSin)); return l.length ? [rng.elegir(l)] : []; }
    if (spec === 'otrosEnemigos') return enemigosDe(a).filter(x => x !== ctx.objetivo);
    if (spec === 'otroEnemigoAzar') { const l = enemigosDe(a).filter(x => x !== ctx.objetivo); return l.length ? [rng.elegir(l)] : []; }
    if (spec === 'todosAliados') return aliadosDe(a);
    if (spec === 'aliadoAzarConCooldown') { const l = aliadosDe(a).filter(x => CATEGORIAS.some(c => x.cds[c] > 0)); return l.length ? [rng.elegir(l)] : []; }   // incluye al propio
    if (spec.enemigosCon) return enemigosDe(a).filter(x => x !== ctx.objetivo && [].concat(spec.enemigosCon).some(id => get(x, id)));
    if (spec.aliadosDistintos) return rng.barajar(aliadosDe(a)).slice(0, spec.aliadosDistintos);
    if (spec === 'sobrevivientes') return (ctx.sobrevivientes || []).filter(x => !x.muerto);
    if (spec.aliadosAzar) return Array.from({ length: spec.aliadosAzar }, () => aliadosDe(a)).filter(l => l.length).map(l => rng.elegir(l));
    if (spec === 'aliadoMasLento') { const l = aliadosDe(a); return l.length ? [l.reduce((x, y) => stats(x).spd <= stats(y).spd ? x : y)] : []; }
    if (spec === 'aliadoMasHerido') { const l = aliadosDe(a); return l.length ? [l.reduce((x, y) => x.hp / maxHp(x) <= y.hp / maxHp(y) ? x : y)] : []; }
    if (spec.azarCon) {
      const { efecto, min = 1 } = spec.azarCon;
      let l = enemigosDe(a).filter(x => todos(x, efecto).length >= min);
      if (ctx.esMovimiento) l = l.filter(x => !get(x, 'aoeDodge'));
      return l.length ? [rng.elegir(l)] : [];
    }
    if (spec.azar) return Array.from({ length: spec.azar }, () => enemigosDe(a)).filter(l => l.length).map(l => rng.elegir(l));
    if (spec.distintos) return rng.barajar(enemigosDe(a)).slice(0, spec.distintos);
    return [];
  }

  function ejecutarAccion(a, acc, ctx = {}) {
    if (acc.tipo === 'secuencia') {    // varias acciones en orden que comparten contexto (p. ej. limpiar y luego curar porCada 'limpiados')
      const c = { ...ctx };
      for (const sub of acc.acciones) ejecutarAccion(a, sub, c);
      return;
    }
    if (acc.tipo === 'limpiar' && acc.total) {   // limpiar "total": N debuffs en total, al azar entre todos los objetivos (no N a cada uno)
      const ts = objetivosAccion(a, acc.a, ctx).filter(t => !t.muerto);
      const elegidos = new Set(rng.barajar(ts.flatMap(t => t.estados.filter(e => EFECTOS[e.id].tipo === 'debuff' && !e.inextinguible
        && (!acc.etiqueta || esDe(e, acc.etiqueta))))).slice(0, acc.total));
      for (const t of ts) if (t.estados.some(e => elegidos.has(e))) ctx.limpiados = (ctx.limpiados || 0) + limpiar(a, t, { ...acc, total: 0, cantidad: 0, lista: elegidos });
      return;
    }
    for (const t of objetivosAccion(a, acc.a, ctx)) {
      if (t.muerto && acc.tipo !== 'curar') continue;
      switch (acc.tipo) {
        case 'efecto':
          for (let i = 0; i < (acc.veces || 1); i++) {
            if (!acc.idAzar) {
              const antes = (acc.alAcertar || acc.megaProb || acc.alFallar) && new Set(t.estados);
              const megaAntes = !!get(t, acc.id)?.mega, hemoAntes = !!get(t, 'hemo');
              intentarEfecto(a, t, acc);
              if (acc.id === 'bleed' && !hemoAntes && get(t, 'hemo') && ctx.acumMov) ctx.acumMov.hemorragias = (ctx.acumMov.hemorragias || 0) + 1;   // condición hemorragiasMin
              const nuevo = antes && t.estados.find(e => e.id === acc.id && !antes.has(e));
              // alFallar: acción si el efecto NO quedó puesto (falló la probabilidad, lo resistió o es inmune); con mega, si no quedó en Mega
              if (acc.alFallar && !(acc.mega ? !megaAntes && get(t, acc.id)?.mega : nuevo)) ejecutarAccion(a, acc.alFallar, { ...ctx, objetivo: t });
              let mega = false;
              if (nuevo && acc.megaProb && !nuevo.mega && rng() < acc.megaProb) {   // megaProb: lo que entró pasa a Mega sin otra tirada (p. ej. Darkseid)
                nuevo.mega = true; nuevo.turnos = Math.max(nuevo.turnos || 0, 2); mega = true;
                emitir('bonoVisible', { a: t.uid, texto: `${EFECTOS[acc.id].icono} ¡${EFECTOS[acc.id].mega || EFECTOS[acc.id].nombre}!` }, t);
              }
              // alAcertar: acción por cada efecto que de verdad quedó puesto (p. ej. +5% Armadura por Bomba de Tengen); si pasó a Mega, alAcertarMega
              const alA = mega && acc.alAcertarMega ? acc.alAcertarMega : acc.alAcertar;
              if (nuevo && alA) ejecutarAccion(a, alA, { ...ctx, objetivo: t });
              continue;
            }
            const ids = acc.sinRepetir ? acc.idAzar.filter(id => !get(t, id)) : acc.idAzar;   // sinRepetir: no elige uno que ya tenga
            if (!ids.length) { emitir('sinEfecto', { a: t.uid, texto: 'Ya tiene todos' }); continue; }
            intentarEfecto(a, t, { ...acc, id: rng.elegir(ids) });
          }
          break;
        case 'curar': {
          const base = acc.base === 'dano' ? (ctx.dano || 0) : acc.base === 'danoCausado' ? (ctx.danoCausado || 0) : acc.base === 'hpMaxObjetivo' ? maxHp(t) : acc.base === 'hpMaxGolpeado' ? (ctx.objetivo ? maxHp(ctx.objetivo) : 0) : acc.base === 'curacion' ? (ctx.curacion || 0) : baseDe(a, acc.escala);
          const veces = acc.porCada ? (ctx[acc.porCada] || 0)     // porCada: 'eliminados' = una vez por cada enemigo eliminado
            : acc.porEnemigoCon ? enemigosDe(a).filter(x => get(x, acc.porEnemigoCon)).length   // porEnemigoCon: una vez por cada enemigo con ese efecto (p. ej. Muzan)
            : acc.porAliadoCon ? aliadosDe(a).filter(x => get(x, acc.porAliadoCon)).length : 1;   // porAliadoCon: por cada aliado con esa marca (p. ej. Yoda)
          if (veces > 0) curar(a, t, base * acc.pct * veces);
          break;
        }
        case 'bonoPermanente': {       // p. ej. +5% HP máx. por cada Quemadura activa en enemigos (permanente, sube también el HP actual)
          const n = acc.por === 'quemadurasEnemigas' ? enemigosDe(a).filter(x => get(x, 'burn')).length
            : acc.por === 'cargasPropias' ? get(a, acc.efecto)?.valor || 0 : 1;   // cargasPropias: por cada carga de quien lo usa (p. ej. Soresu de Obi-Wan)
          if (!n) { emitir('sinEfecto', { a: t.uid, texto: acc.por === 'cargasPropias' ? `Sin ${EFECTOS[acc.efecto]?.nombre || 'cargas'}` : 'Sin quemaduras enemigas' }); break; }
          const antes = maxHp(t), actual = t.permanente[acc.stat] || 0;
          const suma = acc.tope != null ? Math.min(acc.pct * n, acc.tope - actual) : acc.pct * n;   // tope: máximo acumulado
          if (suma <= 1e-9) { emitir('sinEfecto', { a: t.uid, texto: `Máximo de ${NOMBRE_STAT[acc.stat] || acc.stat} alcanzado` }); break; }
          t.permanente[acc.stat] = actual + suma;
          t.hp += maxHp(t) - antes;
          emitir('bonoVisible', { a: t.uid, texto: `+${Math.round(suma * 100)}% ${NOMBRE_STAT[acc.stat] || acc.stat}` }, t);
          break;
        }
        case 'bonoRonda': {            // +stat hasta el final de esta ronda; se acumula con cada uso (p. ej. Copia de Técnicas de Garou Cósmico)
          t.bonoRonda ||= {};
          t.bonoRonda[acc.stat] = (t.bonoRonda[acc.stat] || 0) + acc.pct;
          emitir('bonoVisible', { a: t.uid, texto: `+${Math.round(acc.pct * 100)}% ${NOMBRE_STAT[acc.stat] || acc.stat} (esta ronda)` }, t);
          break;
        }
        case 'danoHpMax':              // daño por efecto = pct × HP máx. del objetivo (jefes: su HP de referencia); no es crítico (p. ej. Saitama)
          danoEfecto(a, t, acc.pct * hpPorcentual(t), acc.color || 0xfacc15, { sinArmadura: !!acc.sinArmadura });
          break;
        case 'ganarHpMax': {           // +HP máx. en puntos fijos, permanente (base 'hpMaxObjetivo' = HP máx. de ctx.objetivo); con curar, se cura lo mismo
          const n = (acc.base === 'hpMaxObjetivo' ? (ctx.objetivo ? maxHp(ctx.objetivo) : 0) : baseDe(a, acc.escala || 'hpMax')) * (acc.pct ?? 1);
          if (n <= 0) break;
          t.permanente.hp = (t.permanente.hp || 0) + n;
          emitir('bonoVisible', { a: t.uid, texto: `+${Math.round(n)} HP máx.` }, t);
          if (acc.curar) curar(a, t, n);
          break;
        }
        case 'activarDoT': {           // hace el daño de un DoT al instante sin consumirlo (cuenta como daño DoT)
          const l = todos(t, acc.efecto);           // todas las acumulaciones (Veneno: escalonado como al inicio del turno)
          if (l.length) danoDoT(t, acc.efecto === 'poison' ? danoVeneno(l) : l.reduce((s, x) => s + x.valor, 0), acc.efecto, a);
          break;
        }
        case 'extenderDuracion': {
          const e = get(t, acc.efecto);
          if (e) { e.dur += acc.rondas || 1; emitir('extension', { a: t.uid, texto: `🔥 +${acc.rondas || 1} ronda` }, t); }
          break;
        }
        case 'transformar': transformar(t, acc.turnos); break;
        case 'quitarTransformacion': quitarTransformacion(t); break;
        case 'extenderInvocaciones': {      // +N turnos a todas sus invocaciones activas
          const l = todos(t, 'summon');
          if (!l.length) break;
          for (const e of l) e.dur += acc.turnos || 1;
          emitir('extension', { a: t.uid, texto: `✦ Invocaciones +${acc.turnos || 1} turno` }, t);
          break;
        }
        case 'reducirCooldown': {           // baja el cooldown de los movimientos indicados de su objetivo (prob: opcional)
          if (acc.prob != null && rng() >= acc.prob) break;
          let n = 0;
          let cats = (acc.categorias || CATEGORIAS).filter(c => t.cds[c] > 0);
          if (acc.azar) { const l = cats.filter(c => t !== a || c !== ctx.categoriaMov); cats = l.length ? [rng.elegir(l)] : []; }   // azar: solo una, sin contar el movimiento que se está usando
          for (const c of cats) { t.cds[c] = Math.max(0, t.cds[c] - (acc.cantidad || 1)); n++; }
          if (n) emitir('extension', { a: t.uid, texto: `⏳ −${acc.cantidad || 1} cooldown` }, t);
          break;
        }
        case 'detonarDoT': {           // hace al instante todo el daño restante de un DoT (valor × rondas que le quedan) y lo quita (salvo inextinguible)
          const e = get(t, acc.efecto);
          if (!e || t.muerto) break;
          const extra = acc.bonoPorCargas ? (ctx.cargas || 0) * acc.bonoPorCargas : 0;   // + % por cargas consumidas por el movimiento
          if (!e.inextinguible) quitar(t, e);
          emitir('bonoVisible', { a: t.uid, texto: acc.texto || '💥 ¡Detonación!' }, t);
          danoDoT(t, e.valor * Math.max(1, e.dur ?? 1) * (1 + extra), acc.efecto, porUid(e.fuente) || a);
          break;
        }
        case 'reanimar': {              // revive hasta N aliados caídos con % de HP y les pone una marca (p. ej. Edo Tensei)
          const caidos = rng.barajar(P.filter(x => x.lado === a.lado && x.muerto && x !== a && !(x.reviveEn > 0) && !(x.revivePasivaRonda > 0) && !x.noRevivir)).slice(0, acc.cantidad || 1);
          ctx.reanimados = (ctx.reanimados || 0) + caidos.length;
          for (const x of caidos) {
            revivir(x, acc.hp ?? .5);
            if (x.muerto || !acc.marca) continue;            // sin marca: solo revive (p. ej. Gul'dan)
            x.estados.push({ id: acc.marca, permanente: true, fuente: a.uid, inmortalMientras: acc.inmortal ? a.uid : null,
              textoInmortal: acc.textoInmortal, alGolpear: acc.alGolpear });
            emitir('efecto', { a: x.uid, id: acc.marca, texto: `${EFECTOS[acc.marca].icono} ${EFECTOS[acc.marca].nombre}` }, x);
          }
          break;
        }
        case 'ejecutar': {             // elimina al instante a un enemigo al azar (con soloRevividos: uno que haya vuelto a la vida), sin importar
          // Escudo, inmortalidad ni último aliento. Nunca a jefes. P. ej. Una Luz en la Oscuridad de Tirion
          const v = rng.elegir(enemigosDe(a).filter(x => !x.jefe && !x.barra && (!acc.soloRevividos || x.revivido)));
          if (!v) break;
          ctx.ejecutados = (ctx.ejecutados || 0) + 1;
          emitir('bonoVisible', { a: v.uid, texto: acc.texto || '✝️ ¡Ejecutado!' }, v);
          v.ultimoDanoDe = a; v.hp = 0;
          morir(v, a, true);
          comprobarFin();
          break;
        }
        case 'eliminarSiHp':           // elimina al instante al objetivo si le queda menos de ese % de HP, igual que "ejecutar". Nunca a jefes ni mini-jefes
          if (t.jefe || t.barra || t.hp >= acc.hpMenor * maxHp(t) || (ctx.mov && (inmuneGolpe(t, ctx.mov) || inmuneMov(t, ctx.mov, a)))) break;
          emitir('bonoVisible', { a: t.uid, texto: acc.texto || '☠️ ¡Ejecutado!' }, t);
          t.ultimoDanoDe = a; t.hp = 0;
          morir(t, a, true);
          break;
        case 'marcar': {               // pone una marca (tipo marca: sin tirada, no se limpia ni disipa) con dueño; si ya la tiene de él, renueva
          if (acc.prob != null && rng() >= acc.prob) break;
          if (t.muerto) break;
          let e = t.estados.find(x => x.id === acc.marca && x.fuente === a.uid);
          const hpAntes = maxHp(t);
          if (e) { if (!e.permanente) e.dur = Math.max(e.dur, acc.dur); e.movId = movId; }
          else if (acc.permanente) { e = { id: acc.marca, permanente: true, fuente: a.uid, movId, bono: acc.bono }; t.estados.push(e); }   // permanente: toda la partida; bono: no se acumula (una marca por dueño)
          else { e = { id: acc.marca, dur: acc.dur, fuente: a.uid, movId }; t.estados.push(e); }
          if (acc.bono) t.hp += Math.max(0, maxHp(t) - hpAntes);      // si sube su HP máx., el HP actual sube lo mismo
          if (S.actuaron.has(t) || S.actual === t) e.nuevo = true;
          emitir('efecto', { a: t.uid, id: acc.marca, texto: `${EFECTOS[acc.marca].icono} ${EFECTOS[acc.marca].nombre}` }, t);
          break;
        }
        case 'zona': {                 // levanta una zona (dur rondas) en el ejecutor; si ya la tiene, renueva la duración
          let e = get(t, 'zona');
          if (e) e.dur = Math.max(e.dur, acc.dur);
          else { e = { id: 'zona', dur: acc.dur, zona: acc.zona, fuente: a.uid }; t.estados.push(e); }
          if (S.actuaron.has(t) || S.actual === t) e.nuevo = true;
          emitir('efecto', { a: t.uid, id: 'zona', texto: `${acc.zona.icono} ${acc.zona.nombre}` }, t);
          break;
        }
        case 'turnoExtra':
          if (acc.maxPorRonda) {          // tope de turnos extra por ronda de ESTA acción (p. ej. Orden 66: 2)
            const k = acc.clave || 'turnoExtra'; t.turnosExtraRonda ||= {};
            if ((t.turnosExtraRonda[k] || 0) >= acc.maxPorRonda) break;
            t.turnosExtraRonda[k] = (t.turnosExtraRonda[k] || 0) + 1;
          }
          if (t !== a || (S.actual && S.actual !== t)) { if (!S.cola.includes(t)) S.cola.push(t); }   // a otro (p. ej. Espíritu de la Fuerza de Yoda) o ganado fuera de su turno (p. ej. Garou al transformarse por un golpe): lo toma al terminar el turno en curso
          else t.turnosExtra = (t.turnosExtra || 0) + 1;
          emitir('turnoExtraGanado', { id: t.uid }, t);
          ganoTurnoExtra(t);
          break;
        case 'ordenarBasico': {        // cada aliado (no él) con esa marca usa su Básico: a un enemigo al azar (o a un aliado al azar si es de apoyo)
          // todos: él primero y luego todo su equipo, sin marca; alObjetivo: los de un objetivo van al enemigo del movimiento si sigue siendo válido
          // categoria: otro movimiento en vez del Básico; otros: sus aliados, sin marca; soloListo: solo si lo podría usar ahora; gastaCooldown: entra en cooldown
          const cat = acc.categoria || 'basico';
          const ordenados = acc.todos ? [a, ...aliadosDe(a).filter(x => x !== a)] : aliadosDe(a).filter(x => x !== a && (acc.otros || x.estados.some(e => e.id === acc.marca)));
          for (const x of ordenados) {
            const mov = x.movimientos.find(m => m.categoria === cat);
            if (!mov || x.muerto || conControl(x) || get(x, 'silence')?.categoria === cat || comprobarFin()) continue;
            if (acc.soloListo && (!opciones(x).find(o => o.categoria === cat)?.disponible || !movimientoConviene(x, mov) || mov.efectos?.some(e => e.accion.tipo === 'ordenarBasico'))) continue;   // sin cadenas de órdenes
            const v = objetivosValidos(x, mov), d = acc.alObjetivo && v.includes(ctx.objetivo) ? ctx.objetivo : v.length ? rng.elegir(v) : null;
            if ((mov.objetivo === 'enemigo' || mov.objetivo === 'aliado') && !d) continue;
            emitir('bonoVisible', { a: x.uid, texto: acc.texto || '¡A la orden!' }, x);
            if (acc.gastaCooldown) x.cds[cat] = cdDe(x, mov.cd || 0);
            ejecutarMovimiento(x, acc.factor != null && mov.pct ? { ...mov, pct: mov.pct * acc.factor } : mov, d, { reaccion: true });   // factor: % del daño normal
          }
          break;
        }
        case 'multiple':      // aplica varias acciones a cada objetivo elegido (los mismos para todas)
          for (const sub of acc.acciones) ejecutarAccion(a, { ...sub, a: 'objetivo' }, { ...ctx, objetivo: t });
          break;
        case 'danoRepartido': {     // un total de daño por efecto repartido al azar (desigual) entre los enemigos
          const total = (acc.base === 'escudosEquipo' ? aliadosDe(a).reduce((s, x) => s + x.escudo, 0)
            : acc.base === 'danoCausado' ? (ctx.danoCausado || 0)      // danoCausado: todo el daño (HP + Escudo) que causó el movimiento
            : acc.base === 'hpMaxEnemigos' ? enemigosDe(a).reduce((s, x) => s + hpPorcentual(x), 0)
            : acc.base === 'hpMaxObjetivo' ? (ctx.objetivo ? hpPorcentual(ctx.objetivo) : 0) : 0) * acc.pct;   // hpMaxObjetivo: HP máx. de quien lo provocó (jefes: su HP de referencia)   // hpMaxEnemigos: p. ej. Lava Golem
          if (total < 1) { emitir('sinEfecto', { a: a.uid, texto: 'Sin escudos en el equipo' }); break; }
          repartirDano(a, total, acc.paquetes || 10, 0xfde68a);
          break;
        }
        case 'invocarAzar': invocarAzar(t, acc.tabla, acc.rarezas, acc.renueva); break;
        case 'potenciarInvocaciones': potenciarInvocaciones(t, acc.potencia || 1, acc.renovar, acc.veces || 1, acc.conAparecer); break;
        case 'escudo':           // Escudo de pct × HP máx. (o la escala indicada) de quien lo pone, durante `dur` rondas (1 por defecto)
          if (acc.prob != null && rng() >= acc.prob) break;
          darEscudo(a, t, (acc.base === 'danoCausado' ? (ctx.danoCausado || 0) : baseDe(a, acc.escala || 'hpMax')) * acc.pct, acc.dur ?? 1);   // base 'danoCausado': el daño total del movimiento
          break;
        case 'limpiar': ctx.limpiados = (ctx.limpiados || 0) + limpiar(a, t, acc); break;
        case 'reiniciarCooldowns': {         // pone en 0 los cooldowns indicados del objetivo
          let n = 0;
          for (const c of acc.categorias || CATEGORIAS) if (t.cds[c] > 0) { t.cds[c] = 0; n++; }
          if (n) emitir('extension', { a: t.uid, texto: '⏳ Cooldowns reiniciados' }, t);
          break;
        }
        case 'formaAzar': {                // una forma al azar del ejecutor (p. ej. Proyección Astral de Luke a cada aliado)
          const l = Object.keys(a.pasiva?.formas || {});
          if (!l.length || t.muerto) break;
          const f = rng.elegir(l);
          aplicarForma(a, t, f);
          const ex = acc.extras?.[f];        // extras { forma: acción }: algo más para quien recibe esa forma (lo ejecuta él mismo)
          if (ex && !t.muerto) ejecutarAccion(t, ex.a ? ex : { ...ex, a: 'propio' }, { objetivo: t, ejecutor: t });
          break;
        }
        case 'golpesPorConteo': {            // un golpe a un enemigo al azar por cada unidad contada (p. ej. debuffs limpiados)
          const n = Math.max(ctx[acc.conteo] || 0, acc.min || 0);   // min: golpea al menos esas veces (p. ej. Rayos de Luz: 1)
          for (let i = 0; i < n && !a.muerto; i++) {
            const e = rng.elegir(enemigosDe(a));
            if (!e) break;
            resolverSobreObjetivo(a, e, { nombre: acc.nombre || 'Golpe', categoria: acc.categoria || 'over', pct: acc.pct, escala: acc.escala || 'dano', color: acc.color }, {});
          }
          break;
        }
        case 'disipar': { const n = disipar(a, t, acc); ctx.disipados = (ctx.disipados || 0) + n; if (ctx.acumMov) ctx.acumMov.disipados = (ctx.acumMov.disipados || 0) + n; break; }   // efectos 'final': curar porCada 'disipados' (todo el movimiento)
        case 'robarHP': robarHP(a, t, acc.pct); break;
        case 'robarVelocidad': {       // roba % de Velocidad al objetivo (permanente) y se la suma, hasta un tope total
          const queda = (acc.tope ?? 1) - (a.velRobada || 0);
          const r = Math.min(acc.pct, queda);
          if (r <= 1e-9 || t.lado === a.lado) break;
          t.permanente.spdPct = (t.permanente.spdPct || 0) - r;
          a.permanente.spdPct = (a.permanente.spdPct || 0) + r;
          a.velRobada = (a.velRobada || 0) + r;
          emitir('bonoVisible', { a: a.uid, texto: `⚡ +${Math.round(r * 100)}% Velocidad robada` }, a, t);
          break;
        }
        case 'clavarAgujas': {         // clava N Agujas Escarlata (sin tirada: las clava el golpe), hasta el máximo
          let e = get(t, 'aguja');
          if (!e) { e = { id: 'aguja', valor: 0, fuente: a.uid }; t.estados.push(e); }
          const antes = e.valor; e.valor = Math.min(DEBUFFS.agujaMax, e.valor + (acc.n || 1));
          if (e.valor !== antes) emitir('efecto', { a: t.uid, id: 'aguja', texto: `📍 ${e.valor} aguja(s)` }, t);
          break;
        }
        case 'ganarCargas': {          // p. ej. Espada del Poder. porBuffObjetivo: N cargas por cada buff del objetivo golpeado (Ira del Elegido)
          const n = acc.porBuffObjetivo ? acc.porBuffObjetivo * (ctx.objetivo?.estados.filter(e => EFECTOS[e.id]?.tipo === 'buff' && e.id !== 'summon').length || 0) : acc.cantidad || 1;
          if (n > 0) ganarCargas(t, n, acc.max || 5, acc.efecto);
          break;
        }
        case 'consumirCargas': {       // gasta N cargas de ese contador; con bonoPorCarga, pierde también el bono de esas cargas (p. ej. Vader)
          const e = get(t, acc.efecto), n = Math.min(acc.cantidad || 1, e?.valor || 0);
          if (!n) break;
          e.valor -= n;
          const bc = t.pasiva?.bonoPorCarga;
          if (bc && bc.efecto === acc.efecto) for (const [stat, pct] of Object.entries(bc.bonos || { [bc.stat]: bc.pct })) t.permanente[stat] = (t.permanente[stat] || 0) - n * pct;
          if (t.hp > maxHp(t)) t.hp = maxHp(t);
          emitir('bonoVisible', { a: t.uid, texto: acc.texto || `−${n} ${EFECTOS[acc.efecto]?.nombre || ''}` }, t);
          emitir('actualizar', {}, t);
          break;
        }
        case 'convertirEfecto': {      // quita el efecto `de` y aplica `en` sin tirada (respeta inmunidades); p. ej. Miedo → Aturdimiento
          const e = get(t, acc.de);
          if (!e) break;
          quitar(t, e);
          aplicarEfecto(a, t, { id: acc.en, irresistible: true, ...(acc.dur ? { dur: acc.dur } : {}) });
          break;
        }
        case 'duplicarCargas': {       // duplica las cargas que tiene de ese contador (p. ej. Explosión de Fuerza)
          const e = get(t, acc.efecto);
          if (e?.valor > 0) { emitir('bonoVisible', { a: t.uid, texto: acc.texto || `×2 ${EFECTOS[acc.efecto]?.nombre || ''}` }, t); ganarCargas(t, e.valor, acc.max || 5, acc.efecto); }
          break;
        }
        case 'absorberEfecto': {        // quita ese efecto de todos (aliados y enemigos) y el destino gana 1 carga por cada uno; p. ej. Símbolo de Esperanza
          let n = 0;
          for (const x of P.filter(x => !x.muerto)) {
            const e = get(x, acc.efecto);
            if (!e) continue;
            quitar(x, e); n++;
            emitir(x.lado === t.lado ? 'limpieza' : 'disipar', { a: x.uid, n: 1 }, x);
          }
          if (n) ganarCargas(t, n, acc.max ?? Infinity, acc.carga);
          break;
        }
        case 'invocar': if (acc.prob == null || rng() < acc.prob) invocar(t, acc.key); break;   // p. ej. Clon de Sombra
        case 'robarHpMax': {           // le quita pct de HP máx. para el resto de la partida y quien lo usa gana esos puntos como HP máx. y se cura lo mismo.
          // A los jefes no se les baja el HP máx.: reciben ese daño (pct de su HP de referencia) y se gana lo mismo. P. ej. Camino Preta de Pain
          let n;
          if (t.jefe || t.barra) {
            if (intocable(t)) break;
            n = Math.min(acc.pct * hpPorcentual(t), Math.max(0, t.hp));
            t.hp -= n;
            emitir('robo', { de: a.uid, a: t.uid, cantidad: n }, t);
            recibioDano(t, n, a);
            if (t.hp <= 0) morir(t, a);
          } else {
            const antesMax = maxHp(t);
            t.permanente.hpPct = (t.permanente.hpPct || 0) - acc.pct;
            n = antesMax - maxHp(t);
            if (t.hp > maxHp(t)) t.hp = maxHp(t);
            emitir('bonoVisible', { a: t.uid, texto: `−${Math.round(acc.pct * 100)}% HP máx.` }, t);
          }
          if (n <= 0 || a.muerto) break;
          a.permanente.hp = (a.permanente.hp || 0) + n;
          emitir('bonoVisible', { a: a.uid, texto: `+${Math.round(n)} HP máx.` }, a);
          curar(a, a, n);
          break;
        }
        case 'reducirHpMax': {         // baja el HP máx. del objetivo para el resto de la partida (con tope); p. ej. Modo Barión
          const nd = acc.porDebuffs ? [...(ctx.teniaAntes || [])].filter(id => EFECTOS[id]?.tipo === 'debuff').length : 1;   // porDebuffs: × debuffs que tenía antes
          const baja = Math.min(acc.pct * nd, (acc.tope ?? 1) - (t.hpMaxReducido || 0));
          if (baja <= 1e-9) break;
          t.hpMaxReducido = (t.hpMaxReducido || 0) + baja;
          t.permanente.hpPct = (t.permanente.hpPct || 0) - baja;
          if (!t.barra && t.hp > maxHp(t)) t.hp = maxHp(t);
          emitir('bonoVisible', { a: t.uid, texto: `−${Math.round(baja * 100)}% HP máx.` }, t);
          break;
        }
        case 'hemorragia': {           // convierte el Sangrado del objetivo en Hemorragia (garantizado, sin tirada)
          const b = get(t, 'bleed');
          if (!b || get(t, 'hemo')) break;
          quitar(t, b); t.estados.push({ id: 'hemo', valor: b.valor, fuente: a.uid });
          emitir('efecto', { a: t.uid, id: 'hemo', texto: '¡HEMORRAGIA!' }, t);
          break;
        }
        case 'golpeDirecto':           // un golpe más a cada destino (p. ej. la Lanza de Draupnir explota sobre los que sangran)
          resolverSobreObjetivo(a, t, { nombre: acc.nombre || 'Golpe', categoria: 'efecto', pct: acc.pct, escala: acc.escala || 'dano', golpes: 1, color: acc.color }, {});
          break;
        case 'danoPorDebuffs': {       // p. ej. Apocalipsis: 10% del HP máx. por Congelación (o Mega) y por Posesión; ignora Armadura
          const n = acc.efectos.filter(id => ctx.teniaAntes?.has(id)).length;
          if (n) danoEfecto(a, t, n * acc.pct * hpPorcentual(t), acc.color, { sinArmadura: true });
          break;
        }
        case 'pasarDebuffs': {               // limpia TODOS los debuffs del equipo y pone cada uno (misma intensidad y duración) a un enemigo al azar, sin tirada; respeta inmunidades
          const lista = [];
          for (const x of aliadosDe(a)) {
            const deb = x.estados.filter(e => EFECTOS[e.id]?.tipo === 'debuff' && !e.inextinguible && !e.permanente);
            if (!deb.length) continue;
            x.estados = x.estados.filter(e => !deb.includes(e));
            emitir('limpieza', { de: a.uid, a: x.uid, n: deb.length }, x);
            lista.push(...deb);
          }
          for (const e of lista) { const d = rng.elegir(enemigosDe(a)); if (d) aplicarEfecto(a, d, { ...copiaDe(e), valor: e.valor, copiaLider: true }); }
          break;
        }
        case 'repartirBuffs': {              // quita TODOS los buffs disipables del equipo enemigo y da cada uno a un aliado al azar
          const lista = [];
          for (const x of enemigosDe(a)) {
            const buf = x.estados.filter(e => EFECTOS[e.id]?.tipo === 'buff' && !EFECTOS[e.id].noDisipable && !e.permanente && e.id !== 'summon');
            if (!buf.length) continue;
            for (const e of buf) quitar(x, e);
            emitir('disipar', { de: a.uid, a: x.uid, n: buf.length }, x);
            lista.push(...buf);
          }
          for (const e of lista) {
            const para = rng.elegir(aliadosDe(a)), mio = para && get(para, e.id);
            if (!para) break;
            if (get(para, 'blockBuffs')) { emitir('sinEfecto', { a: para.uid, texto: '🚫 Buffs bloqueados' }); continue; }
            if (e.id === 'stealth' && get(para, 'taunt')) continue;                       // Provocación y Sigilo no conviven
            if (e.id === 'taunt' && get(para, 'stealth')) quitar(para, get(para, 'stealth'));
            if (mio) {
              if (!mio.permanente) mio.dur = Math.max(mio.dur ?? 0, e.dur ?? 0);
              if (e.valor) mio.valor = e.id === 'shield' ? (mio.valor || 0) + e.valor : Math.max(mio.valor || 0, e.valor);
            } else para.estados.push({ ...e, nuevo: true, fuente: a.uid });
            emitir('extension', { a: para.uid, texto: `🪄 ${EFECTOS[e.id].nombre}` }, para);
          }
          break;
        }
        case 'intercambiarHp': {             // cada aliado cambia su % de HP con el enemigo de su misma posición (si vive). No es daño ni curación: nadie muere ni revive
          // jefes y mini-jefes: no cambian; cada uno cura a todo el equipo curaJefe × su HP de referencia
          const jefes = enemigosDe(a).filter(x => x.jefe || x.barra);
          for (const x of aliadosDe(a)) {
            const y = enemigosDe(a).find(e => e.pos === x.pos && !jefes.includes(e));
            if (!y) continue;
            const fx = x.hp / maxHp(x), fy = y.hp / maxHp(y);
            x.hp = Math.min(1, fy) * maxHp(x); y.hp = Math.min(1, fx) * maxHp(y);
            emitir('bonoVisible', { a: x.uid, texto: `🔄 ${Math.round(fx * 100)}% → ${Math.round(fy * 100)}%` }, x, y);
            emitir('bonoVisible', { a: y.uid, texto: `🔄 ${Math.round(fy * 100)}% → ${Math.round(fx * 100)}%` }, x, y);
          }
          for (const j of jefes) for (const x of aliadosDe(a)) curar(a, x, hpPorcentual(j) * acc.curaJefe);
          break;
        }
        case 'atacarSuEquipo': {             // el objetivo lanza contra sí mismo o su equipo un ataque al azar de los que tiene listos (entra en cooldown). No jefes ni mini-jefes
          if (t.jefe || t.barra || t.lado === a.lado) break;
          reacciones.push(() => {            // espera a que termine el movimiento en curso
            if (t.muerto || conControl(t) || comprobarFin()) return;
            const listos = opciones(t).filter(o => o.disponible).map(o => t.movimientos.find(m => m.categoria === o.categoria))
              .filter(m => (m.pct || m.baseHpObjetivo) && ['enemigo', 'azar', 'todosEnemigos'].includes(m.objetivo));
            const m = rng.elegir(listos);
            if (!m) return;
            emitir('bonoVisible', { a: t.uid, texto: acc.texto || '🌀 ¡Ataca a los suyos!' }, t);
            t.cds[m.categoria] = cdDe(t, m.cd || 0);
            // solo conserva los efectos que caen sobre quien golpea: lo demás beneficiaría a t o dañaría al equipo contrario
            const local = x => (!x.a || x.a === 'objetivo') && (x.acciones || []).every(local);
            const usado = { ...m, efectos: (m.efectos || []).filter(ef => local(ef.accion)), salta: null, rebota: null, golpeExtraContra: null, sobrante: null, entre: null, soloContra: null };
            ejecutarMovimiento(t, usado, m.objetivo === 'enemigo' ? rng.elegir(aliadosDe(t)) : null, { forzado: true, contraSuEquipo: true });
          });
          break;
        }
        case 'transferirBuffs': {            // quita TODOS los buffs disipables del objetivo y se los da al aliado del ejecutor en su misma posición
          const lista = t.estados.filter(e => EFECTOS[e.id]?.tipo === 'buff' && !EFECTOS[e.id].noDisipable && !e.permanente && e.id !== 'summon');
          if (!lista.length) break;
          const vivos = aliadosDe(a), para = vivos.find(x => x.pos === t.pos) || rng.elegir(vivos);   // si el de enfrente cayó: uno al azar
          if (!para) break;
          for (const e of lista) {
            quitar(t, e);
            const mio = get(para, e.id);
            if (mio) { if (!mio.permanente) mio.dur = Math.max(mio.dur ?? 0, e.dur ?? 0); if (e.valor) mio.valor = Math.max(mio.valor || 0, e.valor); }
            else para.estados.push({ ...e, nuevo: true, fuente: a.uid });
          }
          emitir('extension', { a: para.uid, texto: `🪄 +${lista.length} buff(s) de ${t.nombre}` }, para, t);
          break;
        }
        case 'activarCooldown': {            // pone el movimiento del objetivo en su cooldown COMPLETO (si era menor)
          if (acc.prob != null && rng() >= acc.prob) break;
          const m = t.movimientos.find(x => x.categoria === acc.categoria);
          if (!m || (t.cds[acc.categoria] || 0) >= cdDe(t, m.cd || 0)) break;
          t.cds[acc.categoria] = cdDe(t, m.cd || 0);
          emitir('extension', { a: t.uid, texto: `⏳ ${NOMBRE_CAT[acc.categoria]} en cooldown (${m.cd})` }, t);
          break;
        }
        case 'robarBuffs': {                 // quita buffs al azar al objetivo y se los pasa al ejecutor (no invocaciones ni lo no disipable)
          const lista = t.estados.filter(e => EFECTOS[e.id]?.tipo === 'buff' && !EFECTOS[e.id].noDisipable && !e.permanente && e.id !== 'summon');
          for (const e of rng.barajar(lista).slice(0, acc.cantidad || 1)) {
            quitar(t, e);
            const mio = get(a, e.id);
            if (mio) { mio.dur = Math.max(mio.dur ?? 0, e.dur ?? 0); if (e.valor) mio.valor = Math.max(mio.valor || 0, e.valor); }
            else a.estados.push({ ...e, nuevo: true, fuente: a.uid });
            emitir('extension', { a: a.uid, texto: `🪄 Roba ${EFECTOS[e.id].nombre}` }, a, t);
          }
          break;
        }
        case 'danoSegunEnemigos': {          // daño por efecto = suma de pct × HP máx. de cada enemigo con ese efecto (p. ej. Spear)
          const total = enemigosDe(a).filter(x => get(x, acc.efecto)).reduce((s, x) => s + hpPorcentual(x) * acc.pct, 0);
          danoEfecto(a, t, total, 0xf59e0b);
          break;
        }
        case 'usarMovimiento': {            // usa uno de sus movimientos sobre el objetivo (funciona igual que el normal)
          // categoria 'disponible': uno al azar entre los que no están en cooldown ni silenciados (y que la IA usaría)
          // ofensivo: solo los que golpean enemigos
          const mov = acc.categoria === 'disponible' ? rng.elegir(a.movimientos.filter(m => !(a.cds[m.categoria] > 0) && !movBloqueado(a, m.categoria) && movimientoConviene(a, m)
              && (!acc.ofensivo || ['enemigo', 'azar', 'todosEnemigos'].includes(m.objetivo))))
            : a.movimientos.find(m => m.categoria === acc.categoria);
          const usar = d => {
            if (!mov || a.muerto || !d || d.muerto || movBloqueado(a, mov.categoria)) return;
            if (acc.gastaCooldown) a.cds[mov.categoria] = cdDe(a, mov.cd || 0);     // gastaCooldown: entra en cooldown como si lo hubiera usado
            // soloContra + veces: un movimiento de golpes al azar, repetido, que solo elige enemigos con alguno de esos efectos (p. ej. Águila de Sangre)
            if (acc.soloContra && !enemigosDe(a).some(x => acc.soloContra.some(id => get(x, id)))) return;
            const usado = acc.soloContra || acc.veces ? { ...mov, golpes: (mov.golpes || 1) * (acc.veces || 1), soloContra: acc.soloContra } : mov;
            ejecutarMovimiento(a, usado, d, { reaccion: true, contraataque: !!acc.contraataque });
          };
          // despues: espera a que termine el movimiento en curso; si su objetivo cayó, va a otro enemigo al azar
          if (acc.despues) reacciones.push(() => usar(t.muerto ? rng.elegir(enemigosDe(a)) : t));
          else usar(t);
          break;
        }
        case 'danoEfecto': danoEfecto(a, t, (ctx.dano || 0) * acc.fraccion, 0xc084fc); break;
        case 'sumarCooldown': {        // +N turnos de cooldown a uno al azar de esos movimientos del objetivo (p. ej. El Reino de las Sombras)
          const cats = (acc.categorias || CATEGORIAS).filter(c => t.movimientos.some(m => m.categoria === c));
          if (acc.todas) {                   // todas: a cada uno de esos movimientos (p. ej. Voz de la República de Padmé)
            for (const c of cats) t.cds[c] = (t.cds[c] || 0) + (acc.cantidad || 1);
            if (cats.length) emitir('bonoVisible', { a: t.uid, texto: `⏳ +${acc.cantidad || 1} cooldown` }, t);
            break;
          }
          const c = rng.elegir(cats); if (!c) break;
          t.cds[c] = (t.cds[c] || 0) + (acc.cantidad || 1);
          emitir('bonoVisible', { a: t.uid, texto: `⏳ ${NOMBRE_CAT[c]} +${acc.cantidad || 1} cooldown` }, t);
          break;
        }
        case 'reducirStat': {          // baja una estadística del objetivo para el resto de la partida, acumulable hasta un tope (p. ej. Slime: −5 Puntería)
          t.reducido ||= {};
          const baja = Math.min(acc.valor, acc.tope - (t.reducido[acc.stat] || 0));
          if (baja <= 1e-9) break;
          t.reducido[acc.stat] = (t.reducido[acc.stat] || 0) + baja;
          t.permanente[acc.stat] = (t.permanente[acc.stat] || 0) - baja;
          emitir('bonoVisible', { a: t.uid, texto: `−${Math.round(baja * 100)} ${NOMBRE_STAT[acc.stat] || acc.stat}` }, t);
          break;
        }
        case 'sacrificarInvocar': {    // consume la invocación `sacrificio` (o, si no la tiene, `o` invocaciones) e invoca `key` (p. ej. Dragón Alado de Ra)
          const lista = todos(t, 'summon'), sac = lista.find(e => e.key === acc.sacrificio);
          const quitan = sac ? [sac] : lista.length >= acc.o ? lista.slice(0, acc.o) : null;
          if (!quitan) { emitir('sinEfecto', { a: t.uid, texto: 'Sin invocaciones para sacrificar' }); break; }
          t.estados = t.estados.filter(e => !quitan.includes(e));
          for (const e of quitan) emitir('invocacionRetira', { de: t.uid, key: e.key }, t);
          invocar(t, acc.key);
          break;
        }
        case 'liberarAcumulado': {   // libera el daño de su marca acumuladora en un enemigo al azar y pone una marca nueva (en 0)
          const e = get(t, acc.marca), d = rng.elegir(enemigosDe(t));
          if (e?.valor > 0 && d) {
            emitir('bonoVisible', { a: t.uid, texto: acc.texto || '¡Libera el daño!' }, t);
            danoEfecto(t, d, e.valor * (acc.pct ?? 1), EFECTOS[acc.marca].color, { sinArmadura: !!acc.sinArmadura });
          }
          if (e) quitar(t, e);
          if (!t.muerto) { t.estados.push({ id: acc.marca, valor: 0, permanente: true, fuente: t.uid }); emitir('efecto', { a: t.uid, id: acc.marca, texto: EFECTOS[acc.marca].nombre }, t); }
          break;
        }
        case 'liberarReserva': {      // libera el daño absorbido por los Escudos de su equipo (pasiva acumulaEscudos) en un enemigo al azar
          const total = t.reservaEscudos || 0, d = total > 0 && rng.elegir(enemigosDe(t));
          if (d) {
            t.reservaEscudos = 0;
            emitir('bonoVisible', { a: t.uid, texto: acc.texto || '¡Libera el daño!' }, t);
            danoEfecto(t, d, total, acc.color ?? 0x22c55e, { sinArmadura: !!acc.sinArmadura });
          }
          break;
        }
        case 'replicarDoT': {
          const e = ctx.objetivo && get(ctx.objetivo, acc.efecto);
          if (e) danoEfecto(a, t, e.valor * acc.factor * hpPorcentual(t), EFECTOS[acc.efecto].color);
          break;
        }
        case 'propagar': {     // copia un debuff del objetivo principal en su estado actual; cada copia tira Puntería
          // efecto: 'azar' = uno al azar entre los debuffs que el objetivo YA tenía antes del movimiento
          const id = acc.efecto !== 'azar' ? acc.efecto
            : (ctx._propagado ??= rng.elegir([...new Set((ctx.debuffsPrevios || []).map(e => e.id))]) || null);
          const src = id && ctx.estadoDe?.(id);
          if (src) intentarEfecto(a, t, copiaDe(src));
          break;
        }
        case 'detonar': {
          // soloDelMovimiento: solo las que puso este mismo movimiento (p. ej. Lazo Divino); factor: esas estallan ×factor
          const todas = todos(t, 'bomb').filter(b => !acc.soloDelMovimiento || (b.fuente === a.uid && b.movId === ctx.movId)), bombas = todas.slice(0, cupoDetonacion(t));   // las que pasen del cupo del movimiento se quedan
          t.estados = t.estados.filter(e => !bombas.includes(e));
          if (!todas.length) { if (!acc.soloDelMovimiento) emitir('sinEfecto', { a: t.uid, texto: 'Sin bombas' }); }
          else if (!bombas.length) emitir('sinEfecto', { a: t.uid, texto: 'Ya estallaron sus Bombas' });
          const fAntes = S.factorBombas;
          if (acc.factor) S.factorBombas = (fAntes || 1) * acc.factor;
          for (const b of bombas) if (!t.muerto) explotarBomba(t, b, false);
          S.factorBombas = fAntes;
          break;
        }
      }
    }
  }

  // Datos para aplicar una COPIA exacta de un debuff (Propagar): misma intensidad y duración restante
  function copiaDe(e) {
    const c = { id: e.id, valorFinal: e.valor, dur: e.dur };
    if (e.id === 'bomb') c.dur = e.contador;
    if (e.id === 'stun' || e.id === 'possess') { c.turnos = e.turnos; c.mega = e.mega; }
    if (e.id === 'freeze') { c.mega = e.mega; c.capas = e.capas || (e.mega ? 2 : 1); }
    return c;
  }

  function cumple(cond, ctx) {
    if (!cond) return true;
    if (cond.objetivoMarcaMin) { const { marca, min } = cond.objetivoMarcaMin; const e = ctx.objetivo?.estados.find(x => x.id === marca && x.fuente === ctx.ejecutor?.uid); return (e?.valor || 0) >= min; }
    if (cond.sellado !== undefined) return !!ctx.ejecutor && !!ctx.ejecutor.sellado === cond.sellado;   // p. ej. Enkidu: Mega Aturdimiento si ya va en serio
    if (cond.propioCargasMin) return !!ctx.ejecutor && (get(ctx.ejecutor, cond.propioCargasMin.efecto)?.valor || 0) >= cond.propioCargasMin.min;   // p. ej. Escanor con 12 de The One
    if (cond.propioTiene) return !!ctx.ejecutor && !!get(ctx.ejecutor, cond.propioTiene);   // el que ejecuta tiene ese efecto (p. ej. Shinobu envenenada)
    if (cond.objetivoTiene) return !!(ctx.objetivo && get(ctx.objetivo, cond.objetivoTiene));
    if (cond.objetivoTeniaAntes) return [].concat(cond.objetivoTeniaAntes).some(id => ctx.teniaAntes?.has(id));
    if (cond.objetivoTeniaDebuff) return [...(ctx.teniaAntes || [])].some(id => EFECTOS[id]?.tipo === 'debuff');   // cualquier debuff antes del golpe
    if (cond.rompioMega) return !!ctx.rompioMega;
    if (cond.objetivoConBuff) return !!ctx.objetivo && tieneBuff(ctx.objetivo);
    if (cond.objetivoConDebuff) return !!ctx.objetivo && ctx.objetivo.estados.some(e => EFECTOS[e.id]?.tipo === 'debuff');   // algún debuff activo
    if (cond.criticosMin) return (ctx.criticos || 0) >= cond.criticosMin;   // (efectos 'final') golpes críticos del movimiento a enemigos
    if (cond.hemorragiasMin) return (ctx.hemorragias || 0) >= cond.hemorragiasMin;   // (efectos 'final') Sangrados que este movimiento convirtió en Hemorragia
    if (cond.equipo) return !!ctx.ejecutor && tieneEquipo(ctx.ejecutor, cond.equipo);
    if (cond.enemigosCon) { const { efectos, min = 1 } = cond.enemigosCon; return !!ctx.ejecutor && enemigosDe(ctx.ejecutor).filter(x => [].concat(efectos).some(id => get(x, id))).length >= min; }      // algún golpe del movimiento rompió una capa de Mega Congelación
    if (cond.cargasConsumidasMin) return (ctx.cargas || 0) >= cond.cargasConsumidasMin;
    if (cond.objetivoEfectoDurMin) { const e = ctx.objetivo && get(ctx.objetivo, cond.objetivoEfectoDurMin.efecto); return !!e && (e.dur ?? 0) >= cond.objetivoEfectoDurMin.dur; }
    if (cond.algunGolpeadoTenia) return [].concat(cond.algunGolpeadoTenia).some(id => ctx.golpeadosTenian?.has(id));   // uno o una lista (cualquiera)
    if (cond.ultimoGolpeCritico) return !!ctx.ultimoCritico;          // el último golpe del movimiento fue crítico (p. ej. Lazo Divino)
    if (cond.invocacionesMin) return (ctx.invocaciones || 0) >= cond.invocacionesMin;
    if (cond.propioInvocacion) return !!ctx.ejecutor && todos(ctx.ejecutor, 'summon').some(e => e.key === cond.propioInvocacion);   // quien ejecuta tiene esa invocación activa
    if (cond.propioSinInvocacion) return !!ctx.ejecutor && !todos(ctx.ejecutor, 'summon').some(e => e.key === cond.propioSinInvocacion);
    if (cond.objetivoEliminado) return !!ctx.objetivo?.muerto;
    if (cond.objetivoVivo) return !!ctx.objetivo && !ctx.objetivo.muerto;        // el objetivo sobrevivió al movimiento
    if (cond.propioHpMenor != null) return !!ctx.ejecutor && !ctx.ejecutor.muerto && ctx.ejecutor.hp < cond.propioHpMenor * maxHp(ctx.ejecutor);
    if (cond.objetivoHpMinAntes != null) return !!ctx.objetivo && fraccionHp(ctx.objetivo, ctx.hpObjetivoAntes ?? ctx.objetivo.hp) > cond.objetivoHpMinAntes;   // tenía MÁS de ese % antes del movimiento (p. ej. Golpe Serio)
    if (cond.azar != null) return rng() < cond.azar;      // probabilidad simple (p. ej. 50% por golpe de Golpes Normales Consecutivos)
    if (cond.objetivoMasHpQueYo) return !!ctx.objetivo && !!ctx.atacante && (ctx.hpObjetivoAntes ?? ctx.objetivo.hp) > ctx.atacante.hp;
    if (cond.ctxCero) return [].concat(cond.ctxCero).every(k => !(ctx[k] > 0));   // ninguna de esas cuentas del movimiento pasó (p. ej. nadie revivido ni ejecutado)
    if (cond.objetivoOverListo) {      // el objetivo tiene su Over listo para usar (sin cooldown ni Silencio)
      const t = ctx.objetivo;
      return !!t && t.movimientos.some(m => m.categoria === 'over') && !(t.cds.over > 0) && !movBloqueado(t, 'over');
    }
    return true;
  }

  // Gatillos de pasivas (una sola función para todos los personajes)
  function pasivas(p, gatillo, ctx, pa = p.pasiva) {
    if (pa && pa === p.pasiva && pa.tambien) for (const sub of pa.tambien) pasivas(p, gatillo, ctx, { nombre: pa.nombre, ...sub });   // tambien: gatillos extra de la misma pasiva (p. ej. Vader)
    if (p.muerto || !pa || pa.gatillo !== gatillo) return;
    if (pa.filtro?.tipo && pa.filtro.tipo !== ctx.tipo) return;
    if (pa.filtro?.en === 'enemigos' && (!ctx.objetivo || ctx.objetivo.lado === p.lado)) return;
    if (pa.filtro?.en === 'propio' && ctx.objetivo !== p) return;      // solo cuando le pasa a él mismo (p. ej. su propio Veneno lo daña)
    if (pa.filtro?.categorias && !pa.filtro.categorias.includes(ctx.categoria)) return;
    if (pa.filtro?.efectos && !pa.filtro.efectos.includes(ctx.efecto)) return;
    if (pa.filtro?.tipoEfecto && EFECTOS[ctx.efecto]?.tipo !== pa.filtro.tipoEfecto) return;   // p. ej. cualquier buff (Padmé)            // gatillos con efecto (p. ej. alEnemigoRecibeEfecto)
    if (pa.si && ![].concat(pa.si).every(c => cumple(c, { ...ctx, ejecutor: p, objetivo: ctx.objetivo || p }))) return;   // si: condiciones (todas) del dueño (p. ej. HP bajo y 10 marcas)
    if (pa.filtro?.objetivoTiene && !(ctx.objetivo && get(ctx.objetivo, pa.filtro.objetivoTiene))) return;
    if (pa.filtro?.teniaAlMorir && !ctx.teniaAlMorir?.has(pa.filtro.teniaAlMorir)) return;
    if (pa.maxPorRonda && p.usosPasiva >= pa.maxPorRonda) return;
    if (pa.sinControl && conControl(p)) return;            // sinControl: no se activa si tiene un Control que le quita el turno
    if (pa.unaVezPorMovimiento) { if (p.movPasiva === movId) return; p.movPasiva = movId; }   // un solo intento por movimiento
    if (pa.prob != null && rng() >= pa.prob) return;      // probabilidad de la pasiva (si falla, no gasta el uso de la ronda)
    // soloSiCura: si nadie de los destinos puede recibir curación, no se activa ni gasta uso
    if (pa.soloSiCura && !objetivosAccion(p, pa.accion.a, ctx).some(t => !t.muerto && t.hp < maxHp(t) && puedeCurarse(t))) return;
    p.usosPasiva++;
    emitir('pasiva', { id: p.uid, nombre: pa.nombre });
    ejecutarAccion(p, pa.accion, ctx);
  }

  // ================================================================ transformaciones
  // La forma reemplaza estadísticas, movimientos y pasiva; conserva buffs, debuffs, escudos, invocaciones y el líder.
  // turnos = número -> temporal (vuelve a la forma base); sin turnos -> PERMANENTE. Una forma puede tener su propia
  // "transformacion" (cadena: Goku -> Super Saiyajin -> Super Saiyajin 3). Los buffs, debuffs y bonos permanentes se
  // conservan y se aplican sobre las estadísticas base de la nueva forma.
  function transformar(p, turnos) {
    const f = p.transformacion;
    if (!f || p.muerto || (p.forma && !p.forma.permanente)) return;
    const ratio = p.hp / maxHp(p), pasivaAntes = p.pasiva;
    if (!p.formaBase) p.formaBase = { base: p.base, extra: p.extra, pasiva: p.pasiva, movimientos: p.movimientos, cds: p.cds, transformacion: p.transformacion };
    p.formaOriginal ||= { base: p.base, extra: p.extra, pasiva: p.pasiva, movimientos: p.movimientos, transformacion: p.transformacion, lider: p.lider };   // para "quitarTransformacion" (también tras formas permanentes)
    const permViejos = (p.pasiva?.efectosPermanentes || []).filter(id => !(f.pasiva?.efectosPermanentes || []).includes(id));
    if (permViejos.length) p.estados = p.estados.filter(e => !(e.permanente && permViejos.includes(e.id)));   // efectos permanentes de la pasiva anterior (p. ej. Contraataque de Anakin)
    p.base = f.base; p.extra = f.extra || {}; p.pasiva = f.pasiva || null; p.movimientos = clonar(f.movimientos);
    p.transformacion = f.transformacion || null;
    if (f.lider) p.lider = f.lider;                   // la forma trae su propio líder (p. ej. Ra Modo Fénix); esLider no cambia
    if (!f.compartirCooldowns) p.cds = { basico: 0, especial: 0, over: p.movimientos.find(m => m.categoria === 'over')?.cd || 0 };   // el Over empieza con su cooldown completo (salvo formas que comparten cooldowns)
    const hastaMorir = !turnos && !!f.hastaMorir, permanente = !turnos && !hastaMorir;   // hastaMorir: dura hasta que caiga (p. ej. Dark Wukong)
    p.forma = { nombre: f.nombre, imagen: f.imagen, emoji: f.emoji, color: f.color, turnos: turnos || 0, total: turnos || 0, permanente, hastaMorir, recien: true };
    if (permanente) p.formaBase = null;              // ya no hay vuelta atrás
    p.hp = ratio * maxHp(p);                          // se conserva el % de vida
    emitir('transformacion', { id: p.uid, nombre: f.nombre, color: f.color }, p);
    pasivas(p, 'alTransformarse', { objetivo: p }, pasivaAntes);   // usa la pasiva que tenía al transformarse
    for (const x of aliadosDe(p)) if (x !== p && x.pasiva?.alTransformarseAliado) {   // pasiva de un aliado: reacciona cuando otro se transforma (p. ej. Trunks)
      emitir('pasiva', { id: x.uid, nombre: x.pasiva.nombre });
      for (const acc of [].concat(x.pasiva.alTransformarseAliado)) ejecutarAccion(x, acc, { objetivo: p });   // una acción o una lista
    }
  }
  // acción "quitarTransformacion": vuelve a su forma ORIGINAL aunque la forma sea permanente o de una cadena (p. ej. Guadaña Divina
  // de Goku Black). Conserva buffs, debuffs, escudos y cooldowns; cambia los efectos permanentes de la pasiva. Puede volver a
  // transformarse si cumple su condición. Nunca a jefes.
  function quitarTransformacion(p) {
    const o = p.formaOriginal;
    if (!p.forma || !o || p.muerto || p.jefe || p.barra) return false;
    const ratio = p.hp / maxHp(p);
    const permAhora = p.pasiva?.efectosPermanentes || [], permOrig = o.pasiva?.efectosPermanentes || [];
    p.estados = p.estados.filter(e => !(e.permanente && permAhora.includes(e.id) && !permOrig.includes(e.id)));
    for (const id of permOrig) if (!p.estados.some(e => e.permanente && e.id === id)) p.estados.push({ id, permanente: true });
    Object.assign(p, { base: o.base, extra: o.extra, pasiva: o.pasiva, movimientos: clonar(o.movimientos), transformacion: o.transformacion, lider: o.lider, forma: null, formaBase: null });
    p.hp = ratio * maxHp(p);
    emitir('transformacionFin', { id: p.uid }, p);
    emitir('bonoVisible', { a: p.uid, texto: '✖ ¡Transformación anulada!' }, p);
    return true;
  }
  function revertir(p) {
    const ratio = p.hp / maxHp(p), b = p.formaBase;
    Object.assign(p, { base: b.base, extra: b.extra, pasiva: b.pasiva, movimientos: b.movimientos, cds: b.cds, transformacion: b.transformacion, forma: null, formaBase: null });
    p.hp = ratio * maxHp(p);
    emitir('transformacionFin', { id: p.uid }, p);
  }

  // ================================================================ invocaciones
  // Reglas generales: máximo 3 invocaciones activas por invocador; si está lleno, se reemplaza la de menor duración restante.
  // Un tipo ya activo se renueva (salvo que su "max" permita varias, como los Dragones de Ysera).
  const MAX_INVOCACIONES = 3;
  // Duración completa de una invocación con la regla general: si su invocador ya actuó (o está actuando) en esta ronda,
  // no pierde duración al final de ella. Así "dura N" = actúa N veces.
  function duracionCompleta(a, e) {
    e.dur = INVOCACIONES[e.key].dur;
    e.nuevo = S.actuaron.has(a) || S.actual === a;
  }

  function invocar(a, key) {
    const def = INVOCACIONES[key];
    const mismas = todos(a, 'summon').filter(e => e.key === key);
    if (mismas.length >= (def.max || 1)) {
      const vieja = mismas.reduce((x, y) => x.dur < y.dur ? x : y);
      duracionCompleta(a, vieja);
      emitir('invocacionRenueva', { de: a.uid, key }, a);
      return;
    }
    const activas = todos(a, 'summon');
    if (activas.length >= MAX_INVOCACIONES) {
      const cand = activas.filter(x => !INVOCACIONES[x.key].protegida);   // protegida: nunca la reemplaza otra (p. ej. Dragón Alado de Ra)
      const sale = (cand.length ? cand : activas).reduce((x, y) => x.dur < y.dur ? x : y);
      a.estados = a.estados.filter(e => e !== sale);
      emitir('invocacionRetira', { de: a.uid, key: sale.key }, a);
    }
    const e = { id: 'summon', key, fresca: true };
    duracionCompleta(a, e);
    a.estados.push(e);
    emitir('invocacion', { de: a.uid, key, idx: todos(a, 'summon').length - 1, rareza: def.rareza }, a);
    for (const acc of def.alAparecer || []) accionInvocacion(a, e, acc, 1);
    revisarTransformarSi(a);
  }

  // Invocación aleatoria por pesos; nunca repite una que ya esté activa (si no se permiten varias de ese tipo)
  // renueva: si sale una invocación ya activa, se renueva en vez de volver a tirar (así se respetan los pesos de la tabla)
  function invocarAzar(a, tabla, rarezas, renueva = false) {
    const activas = new Set(todos(a, 'summon').map(e => e.key));
    const pool = (TABLAS_INVOCACION[tabla] || []).filter(x => (!rarezas || rarezas.includes(INVOCACIONES[x.key].rareza))
      && (renueva || !activas.has(x.key) || (INVOCACIONES[x.key].max || 1) > 1));
    if (!pool.length) { emitir('sinEfecto', { a: a.uid, texto: 'Todas sus invocaciones están activas' }); return; }
    let r = rng() * pool.reduce((s, x) => s + x.peso, 0);
    const elegido = pool.find(x => (r -= x.peso) < 0) || pool[pool.length - 1];
    invocar(a, elegido.key);
  }

  function elegirObjetivos(a, criterio) {
    const rivales = conProvocacion(enemigosDe(a));
    if (!rivales.length) return [];
    if (criterio === 'todos') return enemigosDe(a);
    if (criterio === 'menorHp') return [rivales.reduce((x, y) => x.hp / maxHp(x) < y.hp / maxHp(y) ? x : y)];
    if (criterio === 'masFuerte') return [rivales.reduce((x, y) => stats(x).dmg >= stats(y).dmg ? x : y)];
    return [rng.elegir(rivales)];
  }

  // Ejecuta UNA acción de una invocación. Los golpes usan las estadísticas del invocador; "potencia" multiplica los %.
  function accionInvocacion(a, e, acc, potencia, forzados) {
    if (a.muerto || S.fin) return;
    const def = INVOCACIONES[e.key];
    const idx = todos(a, 'summon').indexOf(e);
    if (acc.tipo === 'golpe') {
      let extendida = false;                 // extenderSi: +1 de duración si golpea a alguien con ese efecto (1 vez por acción; p. ej. Dragón Alado de Ra)
      for (const t of forzados || elegirObjetivos(a, acc.elegir)) {
        if (t.muerto) continue;
        if (acc.extenderSi && !extendida && get(t, acc.extenderSi) && todos(a, 'summon').includes(e)) {
          extendida = true; e.dur++; emitir('bonoVisible', { a: a.uid, texto: `${def.emoji} ${def.nombre} +1 turno` }, a);
        }
        emitir('invocacionAtaca', { de: a.uid, key: e.key, idx, a: t.uid });
        const extra = acc.golpeExtraSi && get(t, acc.golpeExtraSi) ? 1 : 0;   // p. ej. Drogon: 2.º golpe si tiene Quemadura
        resolverSobreObjetivo(a, t, { nombre: def.nombre, categoria: 'invocacion', pct: acc.pct * potencia, escala: acc.escala || 'dano',
          golpes: (acc.golpes || 1) + extra, area: acc.elegir === 'todos' || !!forzados, color: def.color, efectos: acc.efectos, ignoraEscudo: acc.ignoraEscudo }, { fuente: def.nombre });
        emitir('invocacionVuelve', { de: a.uid, key: e.key });
        procesarReacciones();
      }
      return;
    }
    emitir('invocacionActua', { de: a.uid, key: e.key, idx });
    ejecutarAccion(a, acc.pct ? { ...acc, pct: acc.pct * potencia } : acc, {});
  }

  function actuarInvocacion(a, e, potencia = 1) {
    for (const acc of INVOCACIONES[e.key].acciones || []) accionInvocacion(a, e, acc, potencia);
  }

  function actuanInvocaciones(a) {
    for (const e of todos(a, 'summon')) {
      if (e.fresca || a.muerto || S.fin) continue;
      if (!enemigosDe(a).length) return;
      actuarInvocacion(a, e);
    }
  }

  // Dominio del Monarca: todas actúan de inmediato con potencia extra y (opcional) renuevan su duración
  // veces: cuántas veces actúa cada invocación (en rondas: todas una vez, luego todas otra vez)
  // conAparecer: también repiten su efecto al aparecer (p. ej. Ataque Directo de Marik)
  function potenciarInvocaciones(a, potencia, renovar, veces = 1, conAparecer = false) {
    const lista = todos(a, 'summon');
    if (!lista.length) { emitir('sinEfecto', { a: a.uid, texto: 'Sin invocaciones' }); return; }
    emitir('dominio', { id: a.uid, potencia, veces }, a);
    for (let v = 0; v < veces; v++) for (const e of lista) {
      if (a.muerto || S.fin || !enemigosDe(a).length) break;
      if (conAparecer) for (const acc of INVOCACIONES[e.key].alAparecer || []) accionInvocacion(a, e, acc, 1);
      actuarInvocacion(a, e, potencia);
    }
    if (renovar) for (const e of lista) duracionCompleta(a, e);
    emitir('actualizar', {}, a);
  }

  function desatar(a, mov) {
    const lista = todos(a, 'summon').filter(e => e.key === mov.desatar);
    if (!lista.length) { emitir('sinEfecto', { a: a.uid, texto: 'Sin invocaciones' }); return; }
    for (const e of lista) {
      const golpe = (INVOCACIONES[e.key].acciones || []).find(x => x.tipo === 'golpe') || {};
      accionInvocacion(a, e, { ...golpe, tipo: 'golpe', pct: mov.pctInvocacion }, 1, enemigosDe(a));
    }
    a.estados = a.estados.filter(e => !lista.includes(e));
    emitir('invocacionRetira', { de: a.uid, key: mov.desatar }, a);
  }

  // ================================================================ movimientos
  // Respuesta con el básico fuera de turno (Contraataque, Asistir, respondeFueraDeTurno): no gasta su turno ni su cooldown
  function responderConBasico(x, t, prof, texto) {
    const basico = x.movimientos.find(m => m.categoria === 'basico');
    if (!basico || !t || t.muerto || x.muerto || movBloqueado(x, 'basico')) return;
    emitir('bonoVisible', { a: x.uid, texto }, x);
    ejecutarMovimiento(x, basico, t, { reaccion: true, contraataque: true, prof });
  }

  function resolverSobreObjetivo(a, t, mov, ctx = {}) {
    if (t.muerto) return;
    const hostil = t.lado !== a.lado || ctx.forzado;
    if (hostil && rng() < Math.min(stats(t).block, TOPES.block)) {
      emitir('bloqueo', { de: a.uid, a: t.uid });
      if (t.lado !== a.lado && t.esLider && !t.muerto && t.lider?.alBloquear) ejecutarAccion(t, t.lider.alBloquear, { objetivo: t });   // líder: al bloquear (p. ej. General Kenobi)
      if (t.lado !== a.lado) pasivas(t, 'alBloquear', { atacante: a, objetivo: t });   // pasiva: al bloquear (p. ej. Luke)
      return;
    }
    const cln = hostil && t.lado !== a.lado && t.pasiva?.clones, clon = cln && get(t, cln.efecto);
    if (clon?.valor > 0) {             // pasiva "clones": un clon absorbe por completo este ataque contra él (daño y efectos)
      clon.valor--; if (!clon.valor) quitar(t, clon);
      emitir('bonoVisible', { a: t.uid, texto: cln.texto || '¡Era un clon!' }, t);
      emitir('actualizar', {}, t);
      if (cln.alAbsorber && !a.muerto) ejecutarAccion(t, cln.alAbsorber, { objetivo: a, atacante: a });
      return;
    }
    if (mov.rompeEscudo && hostil && t.escudo > 0) {     // rompeEscudo: destruye todo el Escudo del objetivo antes de golpear (p. ej. Enuma Elish)
      t.escudo = 0;
      emitir('bonoVisible', { a: t.uid, texto: '💥 ¡Escudo destruido!' }, t);
      emitir('actualizar', {}, t);
      perdioEscudo(t);
    }
    if (ctx.acum) for (const e of t.estados) ctx.acum.tenian.add(e.id);     // lo que tenía el objetivo al ser golpeado
    const hpObjetivoAntes = t.hp;
    const ctxGolpe = { ...ctx, teniaAntes: new Set(t.estados.map(e => e.id)) };   // lo que tenía ESTE objetivo antes del movimiento
    const efectosDelGolpe = () => {
      if (t.muerto) return;
      for (const ef of mov.efectos || []) {
        if (ef.cuando && ef.cuando !== 'objetivo') continue;
        const c = { objetivo: t, atacante: a, ejecutor: a, hpObjetivoAntes, cargas: ctx.cargas, teniaAntes: ctxGolpe.teniaAntes, acumMov: ctx.acum, mov };
        if (cumple(ef.condicion, c)) ejecutarAccion(a, ef.accion, c);
      }
    };
    // cada golpe intenta sus efectos: 2 golpes al mismo objetivo = 2 tiradas
    let huboCritico = false;
    if (mov.pct) for (let i = 0; i < (mov.golpes || 1) && !t.muerto; i++) {
      if (ctx.acum) ctx.acum.ultimoCritico = false;              // condición ultimoGolpeCritico (un golpe esquivado o bloqueado por Escudo Sagrado no es crítico)
      const sagrado = hostil && t.lado !== a.lado && get(t, 'escudoSagrado');   // Escudo Sagrado: bloquea seguro el golpe (gasta 1)
      if (sagrado) { if (--sagrado.valor <= 0) quitar(t, sagrado); emitir('esquiva', { a: t.uid, golpe: true, texto: '⚜️ Escudo Sagrado' }); emitir('actualizar', {}, t); continue; }
      if (hostil && t.lado !== a.lado && get(t, 'esquivar') && rng() < BUFFS.esquivar) { emitir('esquiva', { a: t.uid, golpe: true }); continue; }   // Esquivar: ni daño ni efectos de ese golpe
      const cr = golpear(a, t, mov, ctxGolpe); huboCritico = cr || huboCritico;
      if (ctx.acum) ctx.acum.ultimoCritico = !!cr;
      if (cr && ctx.acum && t.lado !== a.lado) ctx.acum.criticos = (ctx.acum.criticos || 0) + 1;   // condición criticosMin
      efectosDelGolpe();
    }
    else efectosDelGolpe();
    // pasiva "potenciaBombas": las Bombas que el enemigo YA tenía antes de este ataque hacen ×factor de daño (una vez por Bomba y ataque)
    const pb = a.pasiva?.potenciaBombas;
    if (pb && mov.pct && !t.muerto && t.lado !== a.lado && ctx.bombasPrevias) for (const b of todos(t, 'bomb')) {
      if (!ctx.bombasPrevias.has(b) || ctx.bombasPotenciadas.has(b)) continue;
      ctx.bombasPotenciadas.add(b); b.valor *= pb.factor;
      emitir('bonoVisible', { a: t.uid, texto: `💣 ¡Bomba ×${pb.factor}!` }, t);
    }
    // pasiva "roboSiObjetivoTiene": roba % del HP máx. a quien ya tenía ese efecto al ser atacado (1 vez por movimiento y objetivo)
    const rb = a.pasiva?.roboSiObjetivoTiene;
    if (rb && mov.pct && !t.muerto && ctxGolpe.teniaAntes.has(rb.efecto) && t.lado !== a.lado && !(ctx.robados ||= new Set()).has(t)) {
      ctx.robados.add(t); robarHP(a, t, rb.pct);
    }
    // "golpeExtraContra": prob. de un golpe más (1 golpe) a OTRO enemigo con ese efecto; ese golpe no provoca otro
    const gx = mov.golpeExtraContra;
    if (gx && !a.muerto && rng() < gx.prob) {
      const l = enemigosDe(a).filter(x => x !== t && get(x, gx.efecto));
      if (l.length) { const d = rng.elegir(l); emitir('golpeExtra', { id: a.uid, a: d.uid }); resolverSobreObjetivo(a, d, { ...mov, golpes: 1, golpeExtraContra: null }, ctx); }
    }
    // "golpeExtraSiCritico": un golpe más (máximo uno) si alguno fue crítico; si el objetivo murió, va a un enemigo al azar
    if (mov.golpeExtraSiCritico && huboCritico && !a.muerto) {
      const destino = !t.muerto ? t : rng.elegir(enemigosDe(a));
      if (destino) { emitir('golpeExtra', { id: a.uid, a: destino.uid }); resolverSobreObjetivo(a, destino, { ...mov, golpes: 1, golpeExtraSiCritico: false }, ctx); }
    }
  }

  // Efectos que un movimiento puede aplicar o propagar (la interfaz los usa, p. ej. para el sonido de un golpe de fuego)
  const formasDe = d => { const l = [d]; for (let f = d.transformacion; f; f = f.transformacion) l.push(f); return l; };
  // ¿Algún movimiento o pasiva (en cualquier forma) aplica ese efecto? (p. ej. Loki envenena desde su pasiva)
  const aplicaEnFormas = (d, id) => formasDe(d).some(f => (f.movimientos || []).some(m => efectosQueAplica(m).includes(id)) || efectosQueAplica({ efectos: [{ accion: f.pasiva?.accion }] }).includes(id));
  function efectosQueAplica(mov) {
    const ids = new Set();
    const ver = acc => {
      if (!acc) return;
      if (acc.tipo === 'efecto' && acc.id) ids.add(acc.id);       // los efectos al azar (idAzar) no cuentan
      if (acc.tipo === 'propagar' && acc.efecto) ids.add(acc.efecto);
      (acc.acciones || []).forEach(ver);
    };
    for (const ef of mov.efectos || []) ver(ef.accion);
    return [...ids];
  }

  let movId = 0;                       // cuenta los movimientos ejecutados (pasivas "una vez por movimiento")
  function ejecutarMovimiento(a, mov, objetivo, ctx = {}) {
    movId++;
    profundidad++;
    moverse(a, mov, objetivo, ctx);
    profundidad--;
    procesarReacciones();
    if (!profundidad) revisarHpBajo();
  }

  function moverse(a, mov, objetivo, ctx) {
    // Confusión: los movimientos de un solo objetivo pueden cambiar de objetivo
    if (!ctx.forzado && get(a, 'confuse') && (mov.objetivo === 'enemigo' || mov.objetivo === 'aliado') && rng() < CONTROL.confusionProb) {
      const nuevo = rng.elegir(P.filter(x => !x.muerto && x !== a));
      if (nuevo) { objetivo = nuevo; emitir('confundido', { id: a.uid, a: nuevo.uid }); }
    }
    if (mov.objetivo === 'todosEnemigos' && !ctx.contraSuEquipo) for (const l of P.filter(x => x.lado !== a.lado && x.esLider && !x.muerto && x.lider?.alEnemigoAoe)) {   // líder "alEnemigoAoe": tira por cada aliado antes del ataque
      const ae = l.lider.alEnemigoAoe;
      for (const x of aliadosDe(l)) if (rng() < ae.prob) aplicarEfecto(l, x, { id: ae.id, dur: ae.dur });
    }
    if (mov.objetivo === 'todosEnemigos' && !ctx.contraSuEquipo)                // pasiva "alEnemigoAoe": reacciona ANTES de que le llegue el ataque de área (p. ej. Escudo de Darkseid)
      for (const x of P.filter(y => y.lado !== a.lado && !y.muerto)) pasivas(x, 'alEnemigoAoe', { objetivo: x, atacante: a });
    // pasiva "redirigirOver { prob, maxPorRonda }": un Over enemigo de UN objetivo contra su equipo cae sobre otro enemigo al azar
    // (incluso el propio atacante), con todo su daño y efectos (p. ej. Agujero Dimensional de Blast)
    if (!ctx.forzado && mov.categoria === 'over' && mov.objetivo === 'enemigo' && objetivo && objetivo.lado !== a.lado) {
      for (const p of P.filter(x => x.lado === objetivo.lado && !x.muerto && x.pasiva?.redirigirOver && !conControl(x))) {
        const ro = p.pasiva.redirigirOver;
        if ((p.redirigidosRonda || 0) >= (ro.maxPorRonda ?? 1) || rng() >= ro.prob) continue;
        const nuevo = rng.elegir(P.filter(x => x.lado === a.lado && !x.muerto));
        if (!nuevo) break;
        p.redirigidosRonda = (p.redirigidosRonda || 0) + 1;
        emitir('pasiva', { id: p.uid, nombre: ro.texto || p.pasiva.nombre });
        emitir('bonoVisible', { a: p.uid, texto: `${ro.texto || 'Portal'}: ¡el Over cae sobre ${nuevo.nombre}!` }, p);
        objetivo = nuevo;
        break;
      }
    }
    // pasiva "desviarST { prob, texto }": un ataque enemigo de UN objetivo y un golpe contra su equipo puede caer sobre alguien
    // del equipo del atacante (incluso él mismo), con todo su daño y efectos (p. ej. Fortaleza Infinita de Nakime)
    if (!ctx.forzado && mov.pct && mov.objetivo === 'enemigo' && (mov.golpes || 1) === 1 && objetivo && objetivo.lado !== a.lado)
      for (const p of aliadosDe(objetivo)) {
        const ds = p.pasiva?.desviarST;
        if (!ds || rng() >= ds.prob) continue;
        const nuevo = rng.elegir(aliadosDe(a));
        if (!nuevo) break;
        emitir('pasiva', { id: p.uid, nombre: p.pasiva.nombre });
        emitir('bonoVisible', { a: p.uid, texto: `${ds.texto || p.pasiva.nombre}: ¡el ataque cae sobre ${nuevo.nombre}!` }, p);
        objetivo = nuevo;
        break;
      }
    const blancos = () => ctx.contraSuEquipo ? aliadosDe(a) : enemigosDe(a);   // contraSuEquipo: sus ataques caen sobre su propio equipo (incluido él)
    // 'azar': cada golpe va a un enemigo al azar (puede repetir; ignora Provocación)
    // entre: N → primero elige hasta N enemigos distintos y reparte los golpes al azar entre ellos (p. ej. Lazo Divino)
    const candAzar = () => blancos().filter(x => !mov.soloContra || mov.soloContra.some(id => get(x, id)));   // soloContra: cada golpe revisa quién tiene el efecto en ese momento
    const grupoAzar = mov.objetivo === 'azar' && mov.entre ? rng.barajar(enemigosDe(a)).slice(0, mov.entre) : null;
    const azar = mov.objetivo === 'azar' ? Array.from({ length: mov.golpes || 1 }, () => rng.elegir(grupoAzar || candAzar())).filter(Boolean) : null;
    const objetivos = azar ? azar : mov.objetivo === 'todosEnemigos' ? (ctx.contraSuEquipo ? aliadosDe(a) : sinEsquiva(enemigosDe(a)))
      : mov.objetivo === 'todosAliados' ? aliadosDe(a)
        : mov.objetivo === 'propio' ? [a] : [objetivo].filter(Boolean);
    emitir('movimiento', { id: a.uid, categoria: mov.categoria, nombre: mov.nombre, estilo: mov.estilo, color: mov.color,
      objetivos: objetivos.map(t => t.uid), forzado: !!ctx.forzado, golpea: !!mov.pct, aplica: efectosQueAplica(mov), elemento: mov.elemento || null });
    const atacanteTenia = new Set(a.estados.map(e => e.id));   // lo que tenía el atacante al empezar (para "atacado por un enemigo con X")
    if (mov.pct && !a.muerto) for (const l of lideresDe(a)) {   // líder "alAtacarCon { efecto, accion }": un aliado ataca con ese efecto activo (p. ej. Cruzada Argenta: cura 20% del HP de Tirion)
      const lc = l.lider?.alAtacarCon;
      if (lc && get(a, lc.efecto)) ejecutarAccion(l, lc.accion, { objetivo: a });
    }

    if (mov.consumeCargas) {                          // consume todas sus cargas (de ese tipo): cada una suma daño a este movimiento
      const idc = mov.consumeCargas.efecto || 'cargas', e = get(a, idc);
      ctx = { ...ctx, cargas: e?.valor || 0 };
      if (e) {
        quitar(a, e); emitir('bono', { id: a.uid, texto: `${EFECTOS[idc].icono} ×${ctx.cargas} cargas` }, a);
        const bc = a.pasiva?.bonoPorCarga;            // con bonoPorCarga, pierde también el bono de las cargas gastadas (p. ej. Soresu)
        if (bc && bc.efecto === idc) for (const [stat, pct] of Object.entries(bc.bonos || { [bc.stat]: bc.pct })) a.permanente[stat] = (a.permanente[stat] || 0) - ctx.cargas * pct;
        if (a.hp > maxHp(a)) a.hp = maxHp(a);
      }
    }
    const hm = get(a, 'hemo');                       // Hemorragia: pierde HP al ejecutar un movimiento
    if (hm) danoDoT(a, hm.valor, 'hemo', fuentesDe([hm]));
    if (!ctx.forzado && !ctx.reaccion) a.cds[mov.categoria] = cdDe(a, mov.cd || 0);
    if (mov.unaVez) (a.usados ||= new Set()).add(mov.nombre);

    if (!a.muerto) {
      const principal = objetivo || objetivos[0] || null;
      const invocacionesAntes = todos(a, 'summon').length;    // invocaciones activas al ejecutar el movimiento
      const vivosAlEmpezar = new Set(objetivos.filter(t => !t.muerto));
      const previos = principal ? clonar(principal.estados) : [];    // para Propagar aunque el objetivo muera
      const miMovId = movId, movEnCursoAntes = S.movEnCurso, movActualAntes = S.movActual;   // las Bombas que ponga este movimiento llevan su id (detonar soloDelMovimiento)
      S.movEnCurso = miMovId;
      S.movActual = { mov, a };                    // movimiento en curso y quien lo usa (inmuneMovSegun: sus golpes y debuffs)
      const c = { ...ctx, acum: { dano: 0, tenian: new Set() },
        bombasPrevias: new Set(enemigosDe(a).flatMap(x => todos(x, 'bomb'))), bombasPotenciadas: new Set() };   // pasiva "potenciaBombas"
      const factorBombasAntes = S.factorBombas;      // movimiento "potenciaBombas": las Bombas que estallen durante él hacen ×factor
      if (mov.potenciaBombas) S.factorBombas = mov.potenciaBombas.factor;
      const detonacionesAntes = S.detonaciones;      // límite de Bombas que pueden estallar a cada portador durante este movimiento
      S.detonaciones = new Map();
      if (mov.invocar) invocar(a, mov.invocar);
      else if (mov.desatar) desatar(a, mov);
      else if (azar) azar.forEach((t, i) => {
        if (mov.soloContra) { t = rng.elegir(candAzar()); if (t) { azar[i] = t; vivosAlEmpezar.add(t); } }
        else if (t.muerto) t = rng.elegir((grupoAzar || []).filter(x => !x.muerto)) || rng.elegir(blancos());   // si el elegido ya cayó, el golpe va a otro enemigo vivo (del grupo, si hay)
        if (!t || a.muerto) return;
        // recorreCiclo: el golpe i usa la fase i del ciclo (su bono de daño y sus efectos), sin cambiar la fase activa
        const f = mov.recorreCiclo ? a.pasiva?.ciclo?.fases?.[i % a.pasiva.ciclo.fases.length] || null : undefined;
        resolverSobreObjetivo(a, t, { ...mov, golpes: 1 }, f !== undefined ? { ...c, fase: f } : c);
        if (f?.alIniciar && !a.muerto) ejecutarAccion(a, f.alIniciar, { objetivo: a });
        if (f?.alFinal && !a.muerto && !t.muerto) ejecutarAccion(a, f.alFinal, { objetivo: t, ejecutor: a });
      });
      else {
        for (const ef of mov.efectos || []) if (ef.cuando === 'antes')     // "antes": se aplican a cada objetivo ANTES de golpear
          for (const t of objetivos) { const cx = { objetivo: t, ejecutor: a }; if (!t.muerto && cumple(ef.condicion, cx)) ejecutarAccion(a, ef.accion, cx); }
        for (const t of objetivos) resolverSobreObjetivo(a, t, mov, c);
        if (mov.salta && !a.muerto) {        // "salta": después del objetivo, salta a N enemigos distintos con otro % (p. ej. Cadena de Relámpagos)
          const otros = rng.barajar(enemigosDe(a).filter(x => !objetivos.includes(x))).slice(0, mov.salta.veces);
          for (const d of otros) {
            if (a.muerto) break;
            emitir('bonoVisible', { a: d.uid, texto: mov.salta.texto || '¡Salta!' }, d);
            resolverSobreObjetivo(a, d, { ...mov, pct: mov.salta.pct, golpes: 1, salta: null }, c);
          }
        }
        if (mov.rebota && !a.muerto) {       // "rebota": si el golpeado queda con hpMenor o menos (o cae), el ataque pasa a otro enemigo al azar
          const golpeados = new Set(objetivos);   // que no haya golpeado en esta ejecución; y así en cadena (p. ej. Rayos Omega de Darkseid)
          let ult = objetivos[0];
          while (ult && !a.muerto && (ult.muerto || ult.hp / maxHp(ult) <= mov.rebota.hpMenor + 1e-9)) {
            const d = rng.elegir(enemigosDe(a).filter(x => !golpeados.has(x)));
            if (!d) break;
            golpeados.add(d);
            emitir('bonoVisible', { a: d.uid, texto: mov.rebota.texto || '¡Rebota!' }, d);
            resolverSobreObjetivo(a, d, { ...mov, golpes: 1, rebota: null }, c);
            ult = d;
          }
        }
      }

      const sobrevivientes = [...new Set(objetivos)].filter(t => !t.muerto && t.lado !== a.lado);
      const eliminados = [...new Set(objetivos)].filter(t => t.muerto && t.lado !== a.lado && vivosAlEmpezar.has(t)).length;
      const final = {
        ejecutor: a, sobrevivientes, eliminados, objetivo: principal, danoCausado: c.acum.dano, golpeadosTenian: c.acum.tenian, ultimoCritico: !!c.acum.ultimoCritico, movId: miMovId, rompioMega: !!c.acum.rompioMega, criticos: c.acum.criticos || 0, hemorragias: c.acum.hemorragias || 0, disipados: c.acum.disipados || 0, invocaciones: invocacionesAntes, esMovimiento: true, categoriaMov: mov.categoria,
        estadoDe: id => (principal && !principal.muerto && get(principal, id)) || previos.find(e => e.id === id),
        debuffsPrevios: previos.filter(e => EFECTOS[e.id]?.tipo === 'debuff'),
      };
      for (const ef of mov.efectos || []) if (ef.cuando === 'final' && cumple(ef.condicion, final)) ejecutarAccion(a, ef.accion, final);
      S.factorBombas = factorBombasAntes;
      S.detonaciones = detonacionesAntes;
      S.movEnCurso = movEnCursoAntes;
      S.movActual = movActualAntes;
      const fa = a.faseActiva;                         // ciclo: efecto final de la fase activa (solo en su turno, con su propio movimiento)
      if (fa?.alFinal && S.actual === a && !ctx.forzado && !ctx.reaccion && !mov.recorreCiclo && !a.muerto) {
        const dest = mov.objetivo === 'enemigo' && principal && !principal.muerto && principal.lado !== a.lado ? principal : rng.elegir(sobrevivientes);
        // alFinalTodos: a TODOS los enemigos golpeados que sigan vivos (si no, a uno: el objetivo o uno golpeado al azar)
        const dests = fa.alFinalTodos ? sobrevivientes.filter(x => !x.muerto && x.lado !== a.lado) : dest ? [dest] : [];
        for (const d of dests) ejecutarAccion(a, fa.alFinal, { objetivo: d, ejecutor: a });
      }
      if (mov.bonoPorUso) {           // el movimiento crece cada vez que se usa (p. ej. Juicio del Astro Rey: +20% por uso)
        a.bonos[mov.categoria] = (a.bonos[mov.categoria] || 0) + mov.bonoPorUso;
        emitir('bono', { id: a.uid, texto: `${mov.nombre} +${Math.round(a.bonos[mov.categoria] * 100)}%` }, a);
      }
      if (mov.bonoPorSobreviviente && sobrevivientes.length) {
        a.bonos[mov.categoria] = (a.bonos[mov.categoria] || 0) + mov.bonoPorSobreviviente * sobrevivientes.length;
        emitir('bono', { id: a.uid, texto: `${mov.nombre} +${Math.round(a.bonos[mov.categoria] * 100)}%` }, a);
      }
    }
    if (!a.muerto && mov.pct && mov.categoria !== 'invocacion' && enemigosDe(a).length) for (const m of pasivasDeReliquia(a)) {   // reliquia "convertir"
      const cv = m.convertir; if (!cv) continue;
      if ((a.conversiones || 0) >= cv.maxBatalla || a.convirtioRonda === S.ronda) continue;
      const caidos = [...new Set(objetivos)].filter(t => t.muerto && t.lado !== a.lado && !t.noRevivir && !t.convertido);
      if (!caidos.length) continue;
      const t = rng.elegir(caidos);
      a.conversiones = (a.conversiones || 0) + 1; a.convirtioRonda = S.ronda;
      t.convertido = { lado: t.lado, hasta: S.ronda + cv.rondas, era: t.esLider };
      t.lado = a.lado; t.esLider = false; t.muerto = false;           // pasa al equipo del portador (sin habilidad de líder)
      t.muerto = true; revivir(t, cv.hp);
      t.estados.push({ id: 'esclavoRuna', permanente: true, fuente: a.uid });
      emitir('bonoVisible', { a: t.uid, texto: '❄️ ¡Esclavo de Frostmourne!' }, t);
    }
    if (!a.muerto && mov.pct && mov.categoria !== 'invocacion') for (const m of pasivasDeReliquia(a)) {   // contador de reliquia: +1 por movimiento
      const ct = m.contador;
      const tipo = mov.objetivo === 'todosEnemigos' ? 'aoe' : (mov.golpes || 1) > 1 ? 'multigolpe' : null;
      if (ct && tipo && ct.al.includes(tipo)) ganarCargas(a, 1, ct.max, ct.efecto);
    }
    emitir('movimientoFin', { id: a.uid, estilo: mov.estilo }, a);
    if (!ctx.contraataque && !ctx.forzado) for (const d of new Set(objetivos)) {
      if (d.lado === a.lado || d.muerto || d.pasiva?.gatillo !== 'alSerAtacado') continue;
      reacciones.push(() => {
        if (a.muerto || d.muerto) return;
        if (d.pasiva.filtro?.atacanteTiene && !atacanteTenia.has(d.pasiva.filtro.atacanteTiene)) return;   // ya lo tenía al atacar
        if (d.estados.some(e => CONTROL.pierdeTurno.includes(e.id) && (e.id !== 'freeze' || e.capas > 0))) return;   // con Control no contraataca
        pasivas(d, 'alSerAtacado', { objetivo: a, atacante: a });
      });
    }
    // gatillo "alGolpeAliado": un enemigo usó un movimiento de UN objetivo que golpea contra él o un aliado (p. ej. Dragón de la Ira de Meliodas)
    if (!ctx.contraataque && !ctx.forzado && mov.objetivo === 'enemigo' && mov.pct && objetivo && objetivo.lado !== a.lado)
      for (const d of aliadosDe(objetivo)) if (d.pasiva?.gatillo === 'alGolpeAliado') reacciones.push(() => {
        if (a.muerto || d.muerto || conControl(d)) return;        // con Control no contraataca
        pasivas(d, 'alGolpeAliado', { objetivo: a, atacante: a });
      });
    // Buffs Contraataque / Asistir y pasiva respondeFueraDeTurno (2026-11-07, Anakin): responden con su BÁSICO.
    // Cada respuesta sube un nivel de profundidad (ctx.prof); a partir de PROF_REACCION ya nada responde: no hay ciclos.
    const prof = ctx.prof || 0;
    if (!ctx.forzado && !a.muerto && prof < PROF_REACCION) {
      if (mov.pct) for (const d of new Set(objetivos)) if (d.lado !== a.lado && get(d, 'counter')) reacciones.push(() => {
        if (a.muerto || d.muerto || conControl(d) || !get(d, 'counter')) return;   // pudo perderlo antes de responder (p. ej. al transformarse)
        responderConBasico(d, a, prof + 1, '⚔️ Contraataque');
      });
      if (mov.categoria === 'especial' && mov.pct && !ctx.reaccion && !ctx.contraataque && objetivos.some(t => t.lado !== a.lado))
        for (const d of aliadosDe(a)) if (d !== a && get(d, 'assist')) reacciones.push(() => {
          if (d.muerto || conControl(d) || !get(d, 'assist')) return;
          const unObjetivo = mov.objetivo === 'enemigo' && (mov.golpes || 1) === 1 && objetivo && !objetivo.muerto && objetivo.lado !== d.lado;
          responderConBasico(d, unObjetivo ? objetivo : rng.elegir(enemigosDe(d)), prof + 1, '🤝 Asistir');
        });
      if (ctx.reaccion || ctx.contraataque) for (const p of enemigosDe(a)) if (p.pasiva?.respondeFueraDeTurno) reacciones.push(() => {
        if (a.muerto || p.muerto || conControl(p) || !p.pasiva?.respondeFueraDeTurno) return;
        responderConBasico(p, a, prof + 1, p.pasiva.respondeFueraDeTurno.texto || '⚡ ¡Responde!');
      });
    }
    if (!ctx.forzado && !a.muerto) for (const p of enemigosDe(a)) pasivas(p, 'alUsarMovimientoEnemigo', { objetivo: a, categoria: mov.categoria });
    if (!ctx.forzado) for (const p of enemigosDe(a)) if (p.pasiva?.rival && esRival(p, a)) ganarOrgullo(p, 1);
  }

  // ================================================================ API pública
  function ejecutar(fn) {
    EV = [];
    fn();
    revisarHpBajo();
    return { eventos: EV, esperando: S.esperando, fin: S.fin };
  }
  // Gatillo "alAliadoHpBajo" (entrada de pasiva con hp: umbral): la PRIMERA vez que cada aliado (no él mismo) queda vivo con
  // ese % de HP o menos, una vez por aliado y por partida. ctx.objetivo = ese aliado (p. ej. Al Rescate de Blast).
  // No procesa reacciones pendientes: se resuelven en su momento normal (si no, cambiarían el turno que ya se está esperando).
  function revisarHpBajo() {
    if (S.fin) return;
    for (const p of P) {
      if (p.muerto || !p.pasiva) continue;
      const entradas = [p.pasiva, ...(p.pasiva.tambien || [])];
      // gatillo "alHpBajoPropio" (con hp): la primera vez que él mismo queda con ese % de HP o menos (una vez por partida)
      const propio = entradas.filter(g => g.gatillo === 'alHpBajoPropio').map(g => g.hp ?? .3);
      if (propio.length && !p.hpBajoPropio && p.hp / maxHp(p) <= Math.max(...propio)) { p.hpBajoPropio = true; pasivas(p, 'alHpBajoPropio', { objetivo: p }); }
      const umbrales = entradas.filter(g => g.gatillo === 'alAliadoHpBajo').map(g => g.hp ?? .3);
      if (!umbrales.length || p.muerto) continue;
      const hp = Math.max(...umbrales);
      for (const x of aliadosDe(p)) {
        if (x === p || x.muerto || x.hp / maxHp(x) > hp) continue;
        p.hpBajoVisto ||= new Set();
        if (p.hpBajoVisto.has(x.uid)) continue;
        p.hpBajoVisto.add(x.uid);
        pasivas(p, 'alAliadoHpBajo', { objetivo: x });
      }
    }
  }

  const crearLado = lado => (lado === 'jugador' ? equipoJugador : equipoRival).forEach((d, i) => P.push(crearPersonaje(d, lado, i)));
  if (invertido) { crearLado('rival'); crearLado('jugador'); } else { crearLado('jugador'); crearLado('rival'); }
  function prepararRival(p, r) {                             // opciones del equipo rival (dificultad de Campaña, Horda, Jefes)
    if (r.sinReliquias) p.slots = (p.slots || []).map(sl => ({ ...sl, relic: null }));
    if (r.sinLider) p.esLider = false;
    p.campana = {};
    if (r.dmgPct) p.campana.dmgPct = r.dmgPct;
    if (r.poder && r.poder !== 1) { p.campana.hpPct = r.poder - 1; p.campana.dmgPct = r.poder - 1; }
    if (r.spdPct) p.campana.spdPct = r.spdPct;
    if (r.spdPlano?.[p.pos]) p.campana.spd = r.spdPlano[p.pos];   // +Velocidad base fija por enemigo (Horda: +1 o +2 cada 3 oleadas)
    if (r.res) p.campana.res = r.res;                          // +Resistencia (puntos), p. ej. dificultad del Jefe de Raid
    if (r.jefe && p.pos === 0) {                             // el Jefe: más HP y una fase de furia al bajar de cierto % de HP
      p.jefe = { furia: false, umbral: r.jefe.umbral ?? .5, dmgPct: r.jefe.dmgPct ?? .25, spdPct: r.jefe.spdPct ?? .15 };
      p.campana.hpPct = (p.campana.hpPct || 0) + (r.jefe.hpExtra ?? .5);
      if (r.hpRefJefe) p.hpRef = p.base.hp * r.hpRefJefe;   // Horda: HP de referencia para el daño por % de HP (ver hpPorcentual)
    }
  }
  for (const p of P.filter(x => x.lado === 'rival')) prepararRival(p, opcionesRival);
  for (const p of P) if (p.pasiva?.rival) elegirRival(p, false);
  for (const p of P) { const ma = p.pasiva?.marcaAliadosQueAplican;    // al inicio: marca con bono a cada aliado (incluido él) cuyos movimientos aplican ese efecto
    if (ma) for (const x of P.filter(x => x.lado === p.lado && aplicaEnFormas(x, ma.efecto)))
      x.estados.push({ id: ma.marca, permanente: true, fuente: p.uid, bono: ma.bono }); }
  for (const p of P) { const bp = p.pasiva?.bonoPorAliadosQueAplican;     // cuenta (al inicio) los aliados cuyos movimientos aplican ese efecto
    if (bp) p.aliadosQueAplican = P.filter(x => x !== p && x.lado === p.lado && aplicaEnFormas(x, bp.efecto)).length; }
  for (const p of P) { const ej = p.pasiva?.enemigoJurado;          // enemigo jurado: se marca como Rival desde el inicio
    if (ej) for (const t of P) if (t.lado !== p.lado && t.id === ej.id) t.estados.push({ id: 'rival', fuente: p.uid, permanente: true }); }
  for (const p of P) p.hp = stats(p).hp;      // con todos creados: incluye bonos de líder al HP máx. (el líder se crea antes que su equipo)
  if (opcionesRival.barra) {                  // Jefe de Raid: su HP real es la barra compartida; stats(p).hp queda de referencia para los efectos por % de HP
    const j = P.find(x => x.lado === 'rival');
    j.barra = { total: opcionesRival.barra.total, creceHemo: opcionesRival.barra.creceHemo }; j.hp = opcionesRival.barra.hp;
  }

  return {
    personajes: P,
    vista,
    stats,
    get esperando() { return S.esperando; },
    get ronda() { return S.ronda; },
    // Estadísticas de cada personaje en la partida (daño real causado, escudo otorgado, curación real, daño recibido, eliminaciones)
    estadisticas: () => P.map(p => ({ uid: p.uid, id: p.id, nombre: p.nombre, lado: p.lado, muerto: p.muerto, ...p.est,
      dano: Math.round(p.est.dano), escudo: Math.round(p.est.escudo), curacion: Math.round(p.est.curacion), recibido: Math.round(p.est.recibido) })),
    iniciar: () => ejecutar(avanzar),

    // Horda: tras ganar una oleada, entra un nuevo equipo rival. Tu equipo conserva HP, muertos, efectos y cooldowns.
    siguienteOleada(equipoRival, opciones = {}) {
      if (S.fin?.ganador !== 'jugador') throw new Error('La oleada no ha terminado');
      for (let i = P.length - 1; i >= 0; i--) if (P[i].uid.startsWith('rival-')) P.splice(i, 1);   // fuera la oleada anterior
      const nuevos = equipoRival.map((d, i) => crearPersonaje(d, 'rival', i));
      P.push(...nuevos);
      for (const p of nuevos) prepararRival(p, opciones);
      for (const p of nuevos) p.hp = stats(p).hp;
      S.fin = null; S.actual = null; S.esperando = null;
      S.actuaron = new Set(P);                     // la ronda en curso se da por terminada: la oleada nueva empieza en una ronda nueva
      S.rondaBase = S.ronda;
      return ejecutar(avanzar);
    },

    // Forma (p. ej. Luke): el jugador la elige al inicio de su turno y se aplica YA (ve sus buffs antes de elegir movimiento).
    // Sigue esperando su movimiento. Las repeticiones mandan la forma con la decisión (actuar) y da lo mismo: no usa azar.
    elegirForma(forma) {
      return ejecutar(() => {
        const a = S.actual;
        if (!a || !S.esperando || !a.formaPendiente || !a.pasiva.formas[forma]) throw new Error('No es momento de elegir forma');
        a.formaPendiente = false;
        aplicarForma(a, a, forma);
        S.esperando = esperaDe(a);
      });
    },

    // El jugador (o la IA) decide: categoría del movimiento + uid del objetivo (si aplica)
    actuar({ categoria, objetivo, forma }) {
      return ejecutar(() => {
        const a = S.actual;
        if (!a || !S.esperando) throw new Error('No es momento de actuar');
        const mov = a.movimientos.find(m => m.categoria === categoria);
        if (!mov || !opciones(a).find(o => o.categoria === categoria)?.disponible) throw new Error('Movimiento no disponible');
        const t = objetivo ? P.find(p => p.uid === objetivo) : null;
        if ((mov.objetivo === 'enemigo' || mov.objetivo === 'aliado') && !objetivosValidos(a, mov).includes(t)) throw new Error('Objetivo no válido');
        S.esperando = null;
        if (a.ciclo) a.cicloI = (a.cicloI || 0) + 1;   // ciclo fijo de ataques (Jefe de Raid)
        if (a.formaPendiente) {                          // forma de este turno: la elegida o, sin elegir, la automática
          a.formaPendiente = false;
          aplicarForma(a, a, forma && a.pasiva.formas[forma] ? forma : formaAuto(a, categoria));
        }
        ejecutarMovimiento(a, mov, t);
        // pasiva "turnoExtraSiMasRapido": si es el más rápido de TODO el campo, gana un turno extra (una vez por ronda)
        if (a.pasiva?.turnoExtraSiMasRapido && !a.muerto && a.turnoRapidoRonda !== S.ronda
            && P.filter(x => !x.muerto && x !== a).every(x => stats(x).spd < stats(a).spd)) {
          a.turnoRapidoRonda = S.ronda; a.turnosExtra = (a.turnosExtra || 0) + 1;
          emitir('turnoExtraGanado', { id: a.uid }, a);
          ganoTurnoExtra(a);
        }
        if (!a.muerto && !comprobarFin()) actuanInvocaciones(a);
        seguirTras(a);
      });
    },

    // Barra de pruebas: aplica un efecto directamente sobre un personaje (solo durante el turno del jugador)
    probar(uid, tipo) {
      return ejecutar(() => {
        const t = P.find(p => p.uid === uid);
        if (!t || t.muerto || !S.esperando) return;
        const fuente = (t.lado === 'jugador' ? vivos('rival') : vivos('jugador'))[0] || t;
        const mov = { nombre: 'Prueba', categoria: 'prueba', pct: 1, escala: 'dano', color: 0xffd0a0 };
        switch (tipo) {
          case 'hit': golpear(fuente, t, mov, {}); break;
          case 'crit': golpear(fuente, t, mov, { forzarCritico: true }); break;
          case 'block': emitir('bloqueo', { de: fuente.uid, a: t.uid }); break;
          case 'heal': curar(t, t, maxHp(t) * .2); break;
          case 'shield': darEscudo(t, t, maxHp(t) * .5, 2); break;
          case 'burn': aplicarEfecto(fuente, t, { id: 'burn', valor: .10, dur: 2 }); break;
          case 'poison': aplicarEfecto(fuente, t, { id: 'poison' }); break;
          case 'bleed': aplicarEfecto(fuente, t, { id: 'bleed' }); break;
          case 'bomb': explotarBomba(t, { valor: .2 }, false); break;
          case 'buff': aplicarEfecto(t, t, { id: 'dmgUp', valor: .25, dur: 2 }); break;
          case 'stun': aplicarEfecto(fuente, t, { id: 'stun' }); break;
          case 'freeze': aplicarEfecto(fuente, t, { id: 'freeze' }); break;
          case 'silence': aplicarEfecto(fuente, t, { id: 'silence', dur: 2 }); break;
          case 'blind': aplicarEfecto(fuente, t, { id: 'blind', dur: 2 }); break;
          case 'wear': aplicarEfecto(fuente, t, { id: 'wear' }); break;
          case 'plague': aplicarEfecto(fuente, t, { id: 'plague', dur: 2 }); break;
          case 'weaken': aplicarEfecto(fuente, t, { id: 'weaken', dur: 2 }); break;
          case 'pierce': aplicarEfecto(t, t, { id: 'pierce', dur: 2 }); break;
          case 'aoeDodge': aplicarEfecto(t, t, { id: 'aoeDodge', dur: 2 }); break;
          case 'solarBurn': aplicarEfecto(fuente, t, { id: 'solarBurn', dur: 2 }); break;
          case 'possess': aplicarEfecto(fuente, t, { id: 'possess' }); break;
          case 'confuse': aplicarEfecto(fuente, t, { id: 'confuse', dur: 2 }); break;
          case 'fear': aplicarEfecto(fuente, t, { id: 'fear', dur: 2 }); break;
          case 'cleanse': limpiar(t, t, {}); break;
          case 'tick': inicioTurno(t); break;
        }
        if (comprobarFin()) { S.esperando = null; return; }
        if (S.actual?.muerto) { S.esperando = null; terminarTurno(S.actual); avanzar(); return; }
        if (S.fin) S.esperando = null;
        else if (S.esperando) S.esperando = esperaDe(P.find(p => p.uid === S.esperando.id));
      });
    },
  };
}
