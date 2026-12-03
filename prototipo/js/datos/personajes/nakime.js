import { espacios } from '../reliquias.js';

// Ficha oficial del usuario (2026-12-03). Nakime (Kimetsu no Yaiba), la biwa de la Fortaleza Infinita: no la dañan los ataques de un
// objetivo ni multigolpe, desvía ataques, confunde a los enemigos hasta que se atacan entre sí e intercambia efectos y HP entre equipos.
export default {
  id: 'nakime',
  franquicia: 'Kimetsu no Yaiba', grupos: ['demonios', 'villanos'],   // campaña: temas de las etapas
  nombre: 'Nakime',
  rol: 'Control', rolSecundario: 'Support',
  sobres: ['phantom'],
  emoji: '🪕', color: '#d4a72c', imagen: 'assets/personajes/nakime.webp',
  base: { hp: 680, dmg: 55, spd: 100 },
  slots: espacios('obsidiana', 'pechera', 'anilloCobre'),

  lider: null,
  pasiva: {
    nombre: 'Fortaleza Infinita',
    desc: 'Mientras viva un aliado, Nakime es inmune al daño de los ataques de un objetivo y multigolpe (sus efectos sí le entran). Los ataques enemigos de un objetivo contra su equipo tienen 25% de probabilidad de caer sobre alguien del equipo atacante al azar (puede ser el propio atacante).',
    inmuneGolpes: true,
    desviarST: { prob: .25, texto: '🚪 Fortaleza Infinita' },
  },
  movimientos: [
    {
      categoria: 'basico', nombre: 'Nota del Biwa', objetivo: 'enemigo', estilo: 'ranged', color: 0xd4a72c,
      pct: .90, escala: 'hp', cd: 0,
      desc: 'Causa 90% (según HP) con 35% de probabilidad de Confusión (2 rondas). Si el objetivo ya tenía Confusión, lanza un ataque al azar de los que tiene listos contra sí mismo o su equipo, y ese ataque entra en cooldown (no afecta a jefes).',
      efectos: [
        { condicion: { objetivoTeniaAntes: 'confuse' }, accion: { tipo: 'atacarSuEquipo', texto: '🪕 ¡Ataca a los suyos!' } },
        { accion: { tipo: 'efecto', id: 'confuse', dur: 2, prob: .35 } },
      ],
    },
    {
      categoria: 'especial', nombre: 'Arte de Sangre', objetivo: 'todosEnemigos', estilo: 'ranged', color: 0xb91c1c,
      cd: 5,
      desc: 'Limpia todos los debuffs de su equipo y los aplica a enemigos al azar (sin tirada de Puntería). Después disipa todos los buffs del equipo enemigo y los reparte entre sus aliados al azar.',
      efectos: [
        { cuando: 'final', accion: { tipo: 'pasarDebuffs', a: 'propio' } },
        { cuando: 'final', accion: { tipo: 'repartirBuffs', a: 'propio' } },
      ],
    },
    {
      categoria: 'over', nombre: 'Colapso', objetivo: 'todosEnemigos', estilo: 'ranged', color: 0xf59e0b,
      cd: 5, cdInicial: 5,
      desc: 'Cada aliado intercambia su % de HP actual con el enemigo de su misma posición. Los jefes no cambian: en su lugar, cada aliado se cura 10% del HP del jefe (su HP de referencia). Después Nakime ejecuta Nota del Biwa 3 veces sobre enemigos al azar.',
      efectos: [
        { cuando: 'final', accion: { tipo: 'intercambiarHp', curaJefe: .10, a: 'propio' } },
        ...Array.from({ length: 3 }, () => ({ cuando: 'final', accion: { tipo: 'usarMovimiento', categoria: 'basico', a: { azar: 1 } } })),
      ],
    },
  ],
};
