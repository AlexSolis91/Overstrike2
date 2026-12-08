// Modo Práctica: arma tu equipo (solo campeones propios) o carga uno guardado y pelea contra la Defensa de Arena
// de un jugador al azar, jugada por la IA. Sin recompensas. El servidor elige al rival (docs/sql/050_modo_practica.sql):
// no se ve antes de pelear ni se puede cambiar.
import * as D from '../servicios/datos.js';
import { perfilActual } from './cuenta.js';
import { equipoCampana, irA } from './menu.js';
import { porId } from '../datos/personajes/index.js';
import { avisar } from './dialogo.js';
import { poderEquipo } from '../motor/poder.js';
import { cargarCuenta } from '../servicios/cuentaBatalla.js';

let jugar = null, ultimo = [], buscando = false;

export function iniciarPractica(opc) { jugar = opc.jugar; }

// Construcción del equipo (inicial: el equipo de la última práctica, para "Cambiar equipo")
export async function abrirPractica(inicial = null) {
  if (!perfilActual()) return avisar('Inicia sesión para jugar Práctica.');
  let col;
  try { col = await D.miColeccion(); } catch (e) { return avisar(D.mensajeError(e)); }
  const propios = new Set((col || []).map(r => r.campeon));
  if (propios.size < 5) return avisar('Necesitas al menos 5 campeones en tu colección.');
  equipoCampana({
    titulo: '🎯 Práctica', rivales: [], propios, sinRival: true, volverTxt: '← Menú',
    inicial: (inicial || ultimo.map(porId)).filter(Boolean),
    alVolver: () => irA('menu'),
    alListo: eq => practicar(eq),
  });
}

// Pide un rival al azar y empieza la batalla (también "Otro combate" desde los resultados)
export async function practicar(eq) {
  if (buscando) return;
  buscando = true;
  try {
    let r;
    try { r = await D.practicaRival(); }
    catch (e) { return avisar(/practica_rival|function/i.test(e?.message || '') ? 'Falta ejecutar docs/sql/050_modo_practica.sql en el servidor.' : D.mensajeError(e)); }
    if (!r) return avisar('Todavía no hay rivales disponibles. Intenta más tarde.');
    const def = (r.defensa || []).map(porId);
    if (def.length !== 5 || def.some(x => !x)) return avisar('No se pudo cargar al rival. Intenta de nuevo.');
    ultimo = eq.map(p => p.id);
    const cuenta = await cargarCuenta().catch(() => null);
    jugar(eq, def, { practica: {
      rival: { nombre: r.nombre, poder: poderEquipo(r.defensa, r.equipo || null) },
      yo: { nombre: perfilActual()?.nombre, poder: poderEquipo(ultimo, cuenta) },
      equipoRival: r.equipo || null,
    } });
  } finally { buscando = false; }
}
