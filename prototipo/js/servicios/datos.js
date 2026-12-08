// Datos del jugador en el servidor: colección, inventario, sobres y todas las acciones (que valida el servidor).
import { supabase } from './supabase.js';

// Si la sesión venció sin renovarse (pestaña dormida, celular en reposo…), la llamada sale sin cuenta y el servidor la
// rechaza sin hacer nada: se renueva la sesión y se repite una vez.
const sesionVencida = e => /JWT expired|permission denied for function/i.test(e?.message || '');
async function q(fn) {
  const sb = await supabase();
  let { data, error } = await fn(sb);
  if (error && sesionVencida(error)) {
    const r = await sb.auth.refreshSession().catch(() => null);
    if (r?.data?.session) ({ data, error } = await fn(sb));
  }
  if (error) throw error;
  return data;
}
const rpc = (nombre, args = {}) => q(sb => sb.rpc(nombre, args));

// Las columnas nuevas llegan con los SQL 004 (vales_sobre) y 005 (rel_sobres, espacios_abiertos); sin ellos se lee lo que exista
async function conRespaldo(fn, completo, basico) {
  try { return await fn(completo); }
  catch (e) { if (!/column|does not exist|schema cache/i.test(e?.message || '')) throw e; return fn(basico); }
}
export const miColeccion = () => conRespaldo(c => q(sb => sb.from('coleccion').select(c)), 'campeon, copias, estrellas, espacios, espacios_abiertos', 'campeon, copias, estrellas, espacios');
const INV = 'oro, frag_runa, frag_otros, runas, vales_sobre, rel_sobres, runas_portal, polvo_arcano, portal_dia, portal_compras';
const inventarioViejo = () => conRespaldo(c => q(sb => sb.from('inventario').select(c).maybeSingle()), INV + ', trofeos_orco, horda_epica_semana', INV + ', trofeos_orco')   // SQL 011 y 015
  .catch(e => { if (!/column|does not exist|schema cache/i.test(e?.message || '')) throw e; return q(sb => sb.from('inventario').select(INV).maybeSingle()); })
  .catch(e => { if (!/column|does not exist|schema cache/i.test(e?.message || '')) throw e; return q(sb => sb.from('inventario').select('oro, frag_runa, frag_otros, runas').maybeSingle()); });
const colFaltante = e => /column|does not exist|schema cache/i.test(e?.message || '');
export const miInventario = () => q(sb => sb.from('inventario').select(INV + ', trofeos_orco, horda_epica_semana, tickets_dorados').maybeSingle())   // SQL 035
  .catch(e => { if (!colFaltante(e)) throw e; return inventarioViejo(); });
export const configSobres = () => q(sb => sb.from('sobres_config').select('id, activo, precio, desde, hasta').order('id'));

export const abrirStarter = id => rpc('abrir_starter', { p_starter: id });
export const tutorialMarcar = clave => rpc('tutorial_marcar', { p_clave: clave });   // docs/sql/038_tutorial.sql
export const tutorialPremio = () => rpc('tutorial_premio');
export const tutorialVale = () => rpc('tutorial_vale');                     // docs/sql/040
export const primerosPasosEstado = () => rpc('primeros_pasos_estado');
export const primerosPasosCobrar = clave => rpc('primeros_pasos_cobrar', { p_clave: clave });
export const abrirSobre = id => rpc('abrir_sobre', { p_sobre: id });
export const ascender = c => rpc('ascender', { p_campeon: c });
export const desbloquearEspacio = (c, con, espacio) => rpc('desbloquear_espacio', { p_campeon: c, p_con: con, p_espacio: espacio });
export const desfragmentar = (c, n) => rpc('desfragmentar', { p_campeon: c, p_cantidad: n });
export const desfragmentarVarios = lista => rpc('desfragmentar_varios', { p_lista: lista });   // [{ campeon, cantidad }] · docs/sql/031_estrellas_moradas.sql
export const combinarRuna = () => rpc('combinar_runa');
export const invocarPortal = c => rpc('invocar_portal', { p_campeon: c });
export const abrirSobreVale = id => rpc('abrir_sobre_vale', { p_sobre: id });

// Reliquias (docs/sql/005_reliquias.sql): cada fila es una copia con sus valores sorteados por el servidor
export const misReliquias = () => conRespaldo(c => q(sb => sb.from('reliquias').select(c).order('obtenida', { ascending: false })),
  'id, reliquia, plana_stat, plana_valor, tiradas, campeon, espacio, obtenida, bloqueada', 'id, reliquia, plana_stat, plana_valor, tiradas, campeon, espacio, obtenida');
export const abrirSobreReliquias = () => rpc('abrir_sobre_reliquias');
export const abrirSobreReliquiasTicket = () => rpc('abrir_sobre_reliquias_ticket');   // Ticket Dorado · docs/sql/035
export const equiparReliquia = (id, campeon, espacio) => rpc('equipar_reliquia', { p_reliquia: id, p_campeon: campeon, p_espacio: espacio });
export const desequiparReliquia = id => rpc('desequipar_reliquia', { p_reliquia: id });
// Polvo Arcano y fusión (docs/sql/006_horda.sql)
export const bloquearReliquia = (id, si) => rpc('bloquear_reliquia', { p_reliquia: id, p_bloquear: si });
export const descomponerReliquias = ids => rpc('descomponer_reliquias', { p_ids: ids });
export const mejorarReliquia = (id, linea) => rpc('mejorar_reliquia', { p_reliquia: id, p_linea: linea });
export const fusionarReliquias = ids => rpc('fusionar_reliquias', { p_ids: ids });
// Forja de los Dioses (docs/sql/025_forja_dioses.sql)
export const misRecetas = () => q(sb => sb.from('recetas_jugador').select('id, legendaria, ingredientes, obtenida').order('obtenida'));
export const forjarLegendaria = (receta, ids) => rpc('forjar_legendaria', { p_receta: receta, p_ids: ids });
export const adminDarReceta = (nombre, legendaria) => rpc('admin_dar_receta', { p_nombre: nombre, p_legendaria: legendaria });

// Horda (docs/sql/006_horda.sql): entrar cuesta 1 Runa de Portal; el servidor cobra cada oleada y cierra la partida
export const hordaEntrar = horda => rpc('horda_entrar', { p_horda: horda });
export const hordaOleada = (partida, oleada) => rpc('horda_oleada', { p_partida: partida, p_oleada: oleada });
export const hordaTerminar = partida => rpc('horda_terminar', { p_partida: partida });
// Continuar una partida (docs/sql/022_horda_reanudar.sql)
export const hordaGuardar = (partida, datos) => rpc('horda_guardar', { p_partida: partida, p_datos: datos });
export const hordaNoReanudable = partida => rpc('horda_no_reanudable', { p_partida: partida });
export const miPartidaHorda = horda => q(sb => sb.from('horda_partidas').select('id, oleada, guardado').eq('horda', horda).eq('terminada', false).order('iniciada', { ascending: false }).limit(1).maybeSingle());
export const miRecordHorda = horda => q(sb => sb.from('horda_partidas').select('oleada').eq('horda', horda).order('oleada', { ascending: false }).limit(1));
export const tiendaHordaComprar = id => rpc('tienda_horda_comprar', { p_reliquia: id });   // docs/sql/011_horda_extras.sql
export const misHitosHorda = horda => q(sb => sb.from('horda_hitos').select('oleada').eq('horda', horda));
// Récords de temporada e histórico, y premios de fin de temporada (docs/sql/035_horda_temporadas_ticket_dorado.sql)
export const hordaRanking = (horda, tipo = 'temporada') => rpc('horda_ranking', { p_horda: horda, p_tipo: tipo });
export const hordaMisRecords = horda => rpc('horda_mis_records', { p_horda: horda });
export const hordaPremiosTemporada = () => rpc('horda_premios_temporada');

// Jefe de Raid (docs/sql/026_jefe_raid.sql)
export const raidEstado = () => rpc('raid_estado');
export const raidUsadosHoy = () => rpc('raid_usados_hoy');
export const raidEntrar = (dificultad, equipo, version) => rpc('raid_entrar', { p_dif: dificultad, p_equipo: equipo, p_version: version });
// Manda también la ronda (docs/sql/029_misiones_raid.sql). Sin ese SQL se usa la versión anterior: el daño se guarda igual.
// Estadísticas de balance (docs/sql/048_estadisticas_admin.sql): lo que hizo cada campeón en un ataque al Jefe de Raid
export const raidEstadisticasGuardar = (ataque, stats) => rpc('raid_estadisticas_guardar', { p_ataque: ataque, p_stats: stats });
export const adminEstadisticasArena = periodo => rpc('admin_estadisticas_arena', { p_periodo: periodo });
export const adminEstadisticasHorda = horda => rpc('admin_estadisticas_horda', { p_horda: horda });
export const adminEstadisticasRaid = dificultad => rpc('admin_estadisticas_raid', { p_dificultad: dificultad });
export const raidTerminar = (ataque, dano, decisiones, ronda) => rpc('raid_terminar', { p_ataque: ataque, p_dano: dano, p_decisiones: decisiones, p_ronda: ronda })
  .catch(e => { if (!/raid_terminar|schema cache|does not exist/i.test(e?.message || '')) throw e; return rpc('raid_terminar', { p_ataque: ataque, p_dano: dano, p_decisiones: decisiones }); });
export const raidReclamar = (dia, dificultad) => rpc('raid_reclamar', { p_dia: dia, p_dif: dificultad });
export const adminRaidEscala = pct => rpc('admin_raid_escala', { p_pct: pct });

// Arena (docs/sql/008_arena.sql)
export const arenaEstado = () => rpc('arena_estado');
export const arenaGuardarEquipo = (tipo, equipo) => rpc('arena_guardar_equipo', { p_tipo: tipo, p_equipo: equipo });
export const arenaAtacar = (ataque, version) => rpc('arena_atacar', { p_ataque: ataque, p_version: version });
export const arenaVenganza = (combate, ataque, version) => rpc('arena_venganza', { p_combate: combate, p_ataque: ataque, p_version: version });
export const arenaResultado = (combate, gano, decisiones) => rpc('arena_resultado', { p_combate: combate, p_gano: gano, p_decisiones: decisiones || null });
export const arenaIntercambiarEquipos = () => rpc('arena_intercambiar_equipos');   // docs/sql/017_arena_intercambiar.sql
export const arenaMisTitulos = () => rpc('arena_mis_titulos');
export const arenaRanking = liga => rpc('arena_ranking', { p_liga: liga || null });
export const arenaHistorial = () => rpc('arena_historial_defensa');
// Notificaciones, perfil de Arena y repeticiones (docs/sql/043_notificaciones_perfil.sql)
export const notificaciones = () => rpc('notificaciones_lista');
export const leerNotificaciones = ids => rpc('notificaciones_leer', { p_ids: ids || null });
export const arenaPerfil = nombre => rpc('arena_perfil', { p_nombre: nombre });
export const arenaRepeticion = combate => rpc('arena_repeticion', { p_combate: combate });
// Práctica (docs/sql/050_modo_practica.sql): la Defensa de Arena de un jugador al azar
export const practicaRival = () => rpc('practica_rival');
// Arena en vivo (docs/sql/009_arena_vivo.sql)
export const arenaVivoBuscar = (ataque, version) => rpc('arena_vivo_buscar', { p_ataque: ataque, p_version: version });
export const arenaVivoCancelar = () => rpc('arena_vivo_cancelar');
export const arenaVivoResultado = (partida, ganador) => rpc('arena_vivo_resultado', { p_partida: partida, p_ganador: ganador });

// Panel social: en línea, chat y desafíos amistosos
export const socialLatido = estado => rpc('social_latido', { p_estado: estado });
export const chatEnviar = (para, texto) => rpc('chat_enviar', { p_para: para, p_texto: texto });
export const chatHistorial = con => rpc('chat_historial', { p_con: con });
export const chatConversaciones = () => rpc('chat_conversaciones');
export const chatLeer = con => rpc('chat_leer', { p_con: con });
export const desafioEnviar = (para, version) => rpc('desafio_enviar', { p_para: para, p_version: version });
export const desafioResponder = (id, aceptar, version) => rpc('desafio_responder', { p_id: id, p_aceptar: aceptar, p_version: version });
export const desafioCancelar = id => rpc('desafio_cancelar', { p_id: id });
export const desafioEquipo = (id, equipo) => rpc('desafio_equipo', { p_id: id, p_equipo: equipo });
export const desafioDatos = id => rpc('desafio_datos', { p_id: id });
export const desafioTerminar = id => rpc('desafio_terminar', { p_id: id });

// Campaña: progreso (solo lectura) y cobrar una victoria (el servidor valida desbloqueo, tiempo entre repeticiones y paga)
// Misiones diarias (docs/sql/016_misiones_runas.sql)
export const misionesEstado = () => rpc('misiones_estado');
export const misionesCobrar = id => rpc('misiones_cobrar', { p_id: id });

export const miCampana = area => q(sb => sb.from('campana_progreso').select('dificultad, etapa, estrellas, victorias, ultima').eq('area', area));
export const campanaCompletar = (area, dificultad, etapa, estrellas) => rpc('campana_completar', { p_area: area, p_dificultad: dificultad, p_etapa: etapa, p_estrellas: estrellas });

// Construcción de Equipos (docs/sql/042_equipos_guardados.sql)
export const misEquipos = () => q(sb => sb.from('equipos_guardados').select('id, nombre, campeones, creado').order('creado'));
export const equipoGuardar = (id, nombre, campeones) => rpc('equipo_guardar', { p_id: id || null, p_nombre: nombre, p_campeones: campeones });
export const equipoBorrar = id => rpc('equipo_borrar', { p_id: id });

// Administrador (el servidor rechaza si no lo es)
export async function adminGuardarSobre(id, cambios) {
  const filas = await q(sb => sb.from('sobres_config').update(cambios).eq('id', id).select());
  if (!filas?.length) throw new Error('El servidor no guardó el cambio (¿tu cuenta es administrador?).');   // RLS no da error: solo no cambia nada
  return filas[0];
}
export const adminDarOro = (nombre, oro) => rpc('admin_dar_oro', { p_nombre: nombre, p_oro: oro });
// Probabilidad de salida por campeón (nivel según su fuerza) y "solo en su sobre"
export const catalogoProbabilidades = () => q(sb => sb.from('campeones').select('id, nombre, nivel, solo_su_sobre').order('nombre'));
export const adminProbabilidad = (id, nivel, solo) => rpc('admin_probabilidad_campeon', { p_campeon: id, p_nivel: nivel, p_solo: solo });

// Fallo de conexión (vale la pena reintentar), no una respuesta del servidor
export const esErrorConexion = e => /fetch|NetworkError|Load failed|import|JWT/i.test(String(e?.message || e || ''));

// Mensajes del servidor → español
export function mensajeError(e) {
  const m = String(e?.message || e || '');
  if (/Failed to fetch|NetworkError|Load failed|import/i.test(m)) return 'No hay conexión con el servidor. Revisa tu internet.';
  if (/permission denied for function/i.test(m)) return 'Se cerró tu sesión. Vuelve a iniciar sesión e inténtalo de nuevo.';
  if (/JWT|not authenticated|Inicia sesión/i.test(m)) return 'Inicia sesión primero.';
  return m || 'Ocurrió un error. Intenta de nuevo.';
}
