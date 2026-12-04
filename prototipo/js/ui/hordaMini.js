// Ventanita flotante de la Horda en segundo plano: oleada, vida del equipo, botín y los botones Ver / Retirarse.
// Se ve en todas las pantallas; dentro de otra batalla queda pequeña (toca para abrirla).
import { hordaEnFondo, retirarFondo, cerrarFondo } from '../servicios/hordaFondo.js';
import { confirmar } from './dialogo.js';
import { RELIQUIAS, RAREZAS } from '../datos/reliquias.js';

const miles = n => Math.round(n || 0).toLocaleString('es-MX');
let el = null, alVer = null, abierta = false;

const ESTADO = { pelea: '⚔️ Peleando', cobrando: '🪙 Cobrando oleada…', entre: '⏳ Siguiente oleada…', red: '📡 Sin conexión: reintentando…', cerrando: '🏳️ Cerrando…' };

function pintar() {
  const f = hordaEnFondo();
  el.classList.toggle('hidden', !f);
  if (!f) return;
  const h = f.h, b = h.botin;
  const enBatalla = document.body.dataset.pantalla === 'partida';
  const chico = typeof matchMedia === 'function' && matchMedia('(max-width: 900px), (max-height: 520px)').matches;   // celular: pastilla también en el menú
  el.classList.toggle('mini', (enBatalla || chico) && !abierta && f.estado !== 'fin');
  if (f.estado === 'fin') {
    const r = f.resultado;
    el.innerHTML = `<div class="hm-tit">${r.retirado ? '🏳️ Te retiraste' : '☠️ Tu equipo cayó'}</div>
      <div class="hm-sub">Oleadas superadas: <b>${r.superadas}</b>${r.record ? ` · Récord: ${r.record}` : ''}</div>
      <div class="hm-botin">🪙 ${miles(b.oro)} · 💎 ${b.reliquias.length}${b.fragmentos ? ` · 🔷 ${b.fragmentos}` : ''}${b.trofeos ? ` · 🏅 ${b.trofeos}` : ''}${b.estelar ? ` · ✨ ${b.estelar}` : ''}</div>
      ${b.reliquias.length ? `<div class="hm-rels">${b.reliquias.map(x => { const c = RELIQUIAS[x.reliquia]; return c ? `<img src="${c.imagen}" title="${c.name}" style="--rc:${RAREZAS[c.rarity].color}" alt="">` : ''; }).join('')}</div>` : ''}
      <div class="hm-bots"><button data-hm="cerrar" class="hd-btn">✔️ Listo</button></div>`;
    return;
  }
  const eq = f.combate.personajes.filter(p => p.lado === 'jugador' && !p.uid.includes('inv'));
  const vida = p => p.muerto ? 0 : Math.max(0, Math.min(1, p.hp / f.combate.stats(p).hp));
  const u = f.ultimo && f.ultimo.n === h.n && f.estado === 'entre' ? f.ultimo : null;
  const ocupado = !['pelea', 'entre', 'error'].includes(f.estado);
  el.innerHTML = `<div class="hm-tit">🧟 Horda · Oleada ${h.n}${h.rango === 'jefe' ? ' 👑' : h.rango === 'miniJefe' ? ' 💀' : ''}</div>
    <div class="hm-sub">${f.estado === 'error' ? `⚠️ ${f.error}` : ESTADO[f.estado] || ''}${u ? ` · +${miles(u.oro)} 🪙${u.reliquia ? ' · +1 💎' : ''}` : ''}</div>
    <div class="hm-vidas">${eq.map(p => `<i title="${p.nombre}" class="${p.muerto ? 'muerto' : ''}"><b style="width:${vida(p) * 100}%"></b></i>`).join('')}</div>
    <div class="hm-botin">🪙 ${miles(b.oro)} · 💎 ${b.reliquias.length}${b.trofeos ? ` · 🏅 ${b.trofeos}` : ''}</div>
    <div class="hm-bots"><button data-hm="ver" class="hd-btn" ${ocupado || f.estado === 'error' || enBatalla ? 'disabled' : ''} title="${enBatalla ? 'Termina tu batalla actual para verla' : ''}">👁 Ver</button><button data-hm="retirar" class="hd-btn sec" ${ocupado ? 'disabled' : ''}>🏳️ Retirarse</button></div>`;
}

export function iniciarHordaMini({ ver }) {
  alVer = ver;
  el = document.createElement('div');
  el.id = 'horda-mini'; el.className = 'hidden';
  document.body.appendChild(el);
  addEventListener('horda-fondo', pintar);
  new MutationObserver(() => { abierta = false; pintar(); }).observe(document.body, { attributes: true, attributeFilter: ['data-pantalla'] });
  el.addEventListener('click', async e => {
    const b = e.target.closest('[data-hm]');
    if (!b) { if (el.classList.contains('mini')) { abierta = true; pintar(); } return; }
    if (b.dataset.hm === 'cerrar') return cerrarFondo();
    if (b.dataset.hm === 'ver') return alVer?.();
    if (b.dataset.hm === 'retirar' && await confirmar('¿Retirarte de la Horda? Te llevas todo el botín que ya cobraste.')) retirarFondo();
  });
}
