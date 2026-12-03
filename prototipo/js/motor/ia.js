// IA simple: elige movimiento y objetivo usando solo lo que el motor ofrece (las mismas reglas que el jugador).
import { INVOCACIONES } from '../datos/invocaciones.js';
import { EFECTOS } from './efectos.js';

// rnd: azar de la IA (por defecto Math.random; en la Arena, uno con semilla para que el servidor pueda repetir la batalla)
export function elegirIA(combate, rnd = Math.random) {
  const esp = combate.esperando;
  const P = combate.personajes;
  const a = P.find(p => p.uid === esp.id);
  const por = uid => P.find(p => p.uid === uid);
  const ratio = p => p.hp / combate.stats(p).hp;
  const pick = arr => arr[Math.floor(rnd() * arr.length)];
  const invocaciones = key => a.estados.filter(e => e.id === 'summon' && (!key || e.key === key)).length;

  if (a.ciclo) {                                             // ciclo fijo (Jefe de Raid): solo elige a quién golpear
    const quiere = a.ciclo[(a.cicloI || 0) % a.ciclo.length];
    const op = esp.opciones.find(o => o.categoria === quiere && o.disponible) || esp.opciones.find(o => o.disponible);
    const mov = a.movimientos.find(m => m.categoria === op.categoria);
    return { categoria: op.categoria, objetivo: mov.objetivo === 'enemigo' || mov.objetivo === 'aliado' ? pick(op.objetivos) : null };
  }

  const planes = [];
  for (const op of esp.opciones) {
    if (!op.disponible) continue;
    const mov = a.movimientos.find(m => m.categoria === op.categoria);
    const acciones = (mov.efectos || []).map(e => e.accion.tipo);
    let objetivo = null;
    const propios = P.filter(p => p.lado === a.lado && !p.muerto), rivales = P.filter(p => p.lado !== a.lado && !p.muerto);
    if (acciones.includes('intercambiarHp')) {     // solo si su equipo gana HP con el cambio (contra jefes: si está herido)
      const sin = rivales.filter(p => !p.jefe && !p.barra);
      const gana = propios.reduce((s, x) => { const y = sin.find(e => e.pos === x.pos); return s + (y ? ratio(y) - ratio(x) : 0); }, 0);
      const herido = sin.length < rivales.length && propios.reduce((s, x) => s + ratio(x), 0) / propios.length < .8;
      if (gana < .2 && !(herido && gana >= 0)) continue;
    }
    if (acciones.includes('pasarDebuffs')) {       // con al menos 2 efectos para mover
      const cuenta = (l, t) => l.reduce((s, p) => s + p.estados.filter(e => EFECTOS[e.id]?.tipo === t && !e.permanente && e.id !== 'summon').length, 0);
      if (cuenta(propios, 'debuff') + cuenta(rivales, 'buff') < 2) continue;
    }

    if (acciones.includes('potenciarInvocaciones') && invocaciones() < 2) continue;   // Dominio: vale la pena con 2+ sombras
    const conMarca = id => P.filter(p => p.lado === a.lado && p !== a && !p.muerto && p.estados.some(e => e.id === id)).length;
    const om = (mov.efectos || []).find(e => e.accion.tipo === 'ordenarBasico')?.accion.marca;   // órdenes (p. ej. Yoda): sin aliados marcados no hace nada
    if (om && mov.objetivo !== 'aliado' && conMarca(om) < 2) continue;
    const oc = (mov.efectos || []).find(e => e.accion.tipo === 'ordenarBasico' && e.accion.soloListo)?.accion.categoria;   // ordenar un movimiento (p. ej. Jon Snow): sin aliados listos no hace nada
    if (oc && !P.some(p => p !== a && p.lado === a.lado && !p.muerto && !(p.cds[oc] > 0))) continue;
    const mc = mov.iaMinEnemigosCon;           // solo vale la pena si suficientes enemigos tienen ese efecto (p. ej. Mil Cortes Divinos); siInvocacion: solo cuenta con esa invocación activa
    if (mc && (!mc.siInvocacion || invocaciones(mc.siInvocacion))) { const en = P.filter(p => p.lado !== a.lado && !p.muerto); if (en.filter(p => p.estados.some(e => e.id === mc.efecto)).length < Math.min(mc.min, en.length)) continue; }
    if (mov.invocar) {
      const def = INVOCACIONES[mov.invocar];
      if (invocaciones(mov.invocar) >= (def.max || 1) && invocaciones() >= 3) continue;
    } else if (mov.desatar) {
      if (invocaciones(mov.desatar) < 2) continue;
    } else if (mov.objetivo === 'enemigo') {
      // pasiva "intocable" (Yoda): no recibe daño mientras viva un aliado suyo; no vale la pena golpearlo si hay otro objetivo
      const intocable = p => (p.pasiva?.intocable || p.pasiva?.inmuneGolpes) && P.some(x => x !== p && x.lado === p.lado && !x.muerto);
      const todos = op.objetivos.map(por), utiles = todos.filter(p => !intocable(p));
      const cands = utiles.length ? utiles : todos;
      const marcas = p => p.estados.find(e => e.id === 'aguja')?.valor || 0;
      if (mov.consumeAgujas && cands.some(marcas)) objetivo = cands.reduce((x, y) => marcas(y) > marcas(x) ? y : x);   // consume marcas: al que más tenga
      else objetivo = rnd() < .4 ? cands.reduce((x, y) => ratio(x) < ratio(y) ? x : y) : pick(cands);
    } else if (mov.objetivo === 'aliado') {
      const cands = op.objetivos.map(por);
      const marca = (mov.efectos || []).find(e => e.accion.tipo === 'marcar')?.accion.marca;
      if (marca) {                         // marcar a un aliado (p. ej. Camino Jedi): al que todavía no la tenga, nunca a sí mismo
        const sin = cands.filter(p => p !== a && !p.estados.some(e => e.id === marca));
        objetivo = pick(sin.length ? sin : cands.filter(p => p !== a).length ? cands.filter(p => p !== a) : cands);
      } else if (acciones.includes('turnoExtra')) {    // regalar un turno (p. ej. Espíritu de la Fuerza): al aliado con más cooldowns por bajar
        const otros = cands.filter(p => p !== a);
        if (!otros.length) continue;
        const cd = p => Object.values(p.cds || {}).reduce((x, y) => x + (y || 0), 0);
        objetivo = otros.reduce((x, y) => cd(y) > cd(x) ? y : x);
      } else if (acciones.includes('limpiar')) {
        const con = cands.filter(p => p.estados.some(e => ['burn', 'poison', 'bleed', 'hemo', 'bomb', 'fear', 'confuse'].includes(e.id)));
        objetivo = con.length ? con.reduce((x, y) => ratio(x) < ratio(y) ? x : y) : null;
        if (!objetivo) continue;
      } else {
        const sanables = acciones.includes('curar') ? cands.filter(p => !p.estados.some(e => e.id === 'solarBurn')) : cands;   // Quemadura Solar: curarlo lo daña
        if (!sanables.length) continue;
        objetivo = sanables.reduce((x, y) => ratio(x) < ratio(y) ? x : y);
        if (acciones.includes('curar') && ratio(objetivo) > .85) continue;
      }
    } else if (mov.objetivo === 'todosAliados' && acciones.includes('curar') && !acciones.includes('efecto') && !acciones.includes('escudo')) {
      if (P.filter(p => p.lado === a.lado && !p.muerto).every(p => ratio(p) > .8)) continue;
    }
    planes.push({ categoria: op.categoria, objetivo: objetivo?.uid || null });
  }

  if (!planes.length) {                 // nada "ideal": usa el primer movimiento disponible con un objetivo válido
    const op = esp.opciones.find(o => o.disponible && (o.objetivos.length || !['enemigo', 'aliado'].includes(a.movimientos.find(m => m.categoria === o.categoria).objetivo)));
    return { categoria: op.categoria, objetivo: op.objetivos[0] || null };
  }
  const de = c => planes.find(p => p.categoria === c);
  if (de('over') && rnd() < .75) return de('over');
  if (de('especial') && rnd() < .7) return de('especial');
  return de('basico') || planes[0];
}
