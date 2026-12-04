// Horda en segundo plano: la misma partida sigue peleando sin animaciones (IA en los dos lados) mientras el jugador hace otras cosas.
// Cada decisión se guarda igual que en pantalla (g.dec), así la partida se puede volver a ver ("Ver") o continuar después.
// El ritmo imita la batalla animada en ×2, para que el oro por hora sea el mismo que viéndola.
// Los avisos a la interfaz salen con el evento 'horda-fondo' (window).
import { elegirIA } from '../motor/ia.js';
import { oleada, defsOleada } from '../datos/horda/horda.js';
import { huellaCombate } from '../motor/hordaReanudar.js';
import { guardarLocal, borrarLocal } from './hordaGuardada.js';

// ms por decisión y entre oleadas (medidos en la batalla animada a ×2)
export const RITMO = { decision: 2400, entreOleadas: 8000 };

let actual = null;                       // { combate, h, estado, srv, ritmo, ultimo, resultado, error }
export const hordaEnFondo = () => actual;
const avisarUI = () => { try { dispatchEvent(new Event('horda-fondo')); } catch { /* sin ventana (pruebas) */ } };
const esperar = ms => new Promise(ok => setTimeout(ok, ms));
const esperarRed = ms => new Promise(ok => {
  if (typeof addEventListener !== 'function') return setTimeout(ok, ms);
  const listo = () => { clearTimeout(t); removeEventListener('online', listo); ok(); };
  const t = setTimeout(listo, ms);
  addEventListener('online', listo);
});
const esConexion = e => /fetch|network|conexi/i.test(e?.message || '');

// Suma lo que pagó el servidor por la oleada h.n al botín (una sola vez por oleada)
export function sumarBotin(h, r) {
  if (!r || (h.botinHasta || 0) >= h.n) return;
  const b = h.botin;
  b.oro += r.oro + (r.hito?.oro || 0);
  if (r.reliquia) b.reliquias.push(r.reliquia);
  b.fragmentos += r.fragmentos || 0;
  b.trofeos = (b.trofeos || 0) + (r.trofeos || 0) + (r.hito?.trofeos || 0);
  if (r.hito?.epica) b.reliquias.push(r.hito.epica);
  b.estelar = (b.estelar || 0) + (r.polvo_estelar || 0);
  h.botinHasta = h.n;
}

// Arranca en segundo plano. entre: la oleada h.n ya se ganó y se cobró (h.prox lista). srv: { oleada(partida, n), guardar(partida, g), terminar(partida) }
export function iniciarFondo({ combate, h, entre = false, srv, ritmo = RITMO }) {
  const f = { combate, h, estado: entre ? 'entre' : 'pelea', srv, ritmo, ultimo: null, resultado: null, error: '' };
  actual = f;
  avisarUI();
  correr(f);
  return f;
}

const sigue = f => actual === f && !f.parado;
function registrar(g, d) {
  if (!g) return;
  g.dec[g.dec.length - 1].push(d.forma ? [d.categoria, d.objetivo || null, d.forma] : [d.categoria, d.objetivo || null]);
  guardarLocal(g);
}

async function correr(f) {
  while (sigue(f)) {
    if (f.estado === 'entre') {
      await esperar(f.ritmo.entreOleadas);
      if (!sigue(f) || f.estado !== 'entre') return;
      siguienteOleada(f);
      avisarUI();
      continue;
    }
    if (f.estado !== 'pelea') return;
    await esperar(f.ritmo.decision);
    if (!sigue(f) || f.estado !== 'pelea') return;
    if (!f.combate.esperando) return;
    const d = elegirIA(f.combate);
    registrar(f.h.g, d);
    const r = f.combate.actuar(d);
    if (r.fin) {
      if (r.fin.ganador === 'jugador') await oleadaGanada(f);
      else await terminar(f, false);
    }
    avisarUI();
  }
}

async function cobrar(f) {
  const h = f.h;
  if (!h.partida) return null;
  for (let i = 0; ; i++) {
    try { return await f.srv.oleada(h.partida, h.n); }
    catch (e) {
      if (!sigue(f)) return null;
      if (/rápido/i.test(e?.message || '')) await esperar(10500);   // el servidor pide 10 s entre oleadas
      else if (esConexion(e)) { f.estado = 'red'; avisarUI(); await esperarRed(Math.min(2000 * 2 ** i, 15000)); f.estado = 'cobrando'; }
      else throw e;
      if (!sigue(f)) return null;
    }
  }
}

async function oleadaGanada(f) {
  const h = f.h;
  if (h.g) { h.g.marcas[h.n] = huellaCombate(f.combate); guardarLocal(h.g); }
  f.estado = 'cobrando'; avisarUI();
  let r = null;
  try { r = await cobrar(f); }
  catch (e) { if (sigue(f)) { f.estado = 'error'; f.error = e?.message || String(e); avisarUI(); } return; }
  if (!sigue(f)) return;
  sumarBotin(h, r);
  f.ultimo = r ? { n: h.n, ...r } : null;
  if (h.g && r) { h.g.botin = h.botin; h.g.botinHasta = h.botinHasta; guardarLocal(h.g); f.srv.guardar(h.partida, h.g)?.catch?.(() => null); }
  h.prox = oleada(h.n + 1);
  f.estado = 'entre';
}

function siguienteOleada(f) {
  const h = f.h, o = h.prox;
  h.n++; h.rango = o.rango;
  if (h.g) { h.g.olas.push(o.enemigos); (h.g.spd ||= []).push(o.spd); h.g.dec.push([]); guardarLocal(h.g); }
  f.combate.siguienteOleada(defsOleada(o), o.opciones);
  f.estado = 'pelea';
}

// Termina la partida (cayó o se retiró): el servidor cierra y suma el récord; el botín ya está cobrado
async function terminar(f, retirado, ganadas = f.h.n - 1) {
  const h = f.h;
  f.estado = 'cerrando'; avisarUI();
  let res = null;
  if (h.partida && !h.cerrada) {
    h.cerrada = true;
    res = await f.srv.terminar(h.partida).catch(() => null);
    borrarLocal(h.partida);
  }
  f.resultado = { retirado, superadas: res?.oleada ?? ganadas, record: res?.record || null, botin: h.botin };
  f.estado = 'fin';
  avisarUI();
}

// Retirarse desde la ventanita (no mientras cobra una oleada)
export async function retirarFondo() {
  const f = actual;
  if (!f || !['pelea', 'entre', 'error'].includes(f.estado)) return false;
  const ganadas = f.estado === 'entre' ? f.h.n : f.h.n - 1;
  f.estado = 'cerrando';
  await terminar(f, true, ganadas);
  return true;
}

// Volver a la pantalla de batalla: deja de correr aquí y entrega el combate (no mientras cobra ni si ya terminó)
export function tomarFondo() {
  const f = actual;
  if (!f || !['pelea', 'entre'].includes(f.estado)) return null;
  if (f.estado === 'entre') siguienteOleada(f);
  f.parado = true; actual = null;
  avisarUI();
  return { combate: f.combate, h: f.h };
}

// Cerrar la ventanita del resumen final
export function cerrarFondo() {
  if (actual?.estado !== 'fin') return;
  actual = null;
  avisarUI();
}
