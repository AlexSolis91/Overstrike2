import { espacios } from '../reliquias.js';

// Ficha oficial del usuario (2026-12-02). Ragnar Lothbrok (Vikings), padre de Bjorn. Daño con Sangrado: busca convertirlo en
// Hemorragia (Contraataque, turno extra), remata con el Águila de Sangre y vuelve de la muerte cuando cae un aliado.
export default {
  id: 'ragnar-lothbrok',
  franquicia: 'Vikings', grupos: ['reyes', 'guerreros'],   // campaña: temas de las etapas
  nombre: 'Ragnar Lothbrok',
  rol: 'Daño', rolSecundario: 'DoTer',
  sobres: ['bloodline'],
  emoji: '🪓', color: '#14b8a6', imagen: 'assets/personajes/ragnar-lothbrok.webp',
  base: { hp: 720, dmg: 75, spd: 106 },
  slots: espacios('obsidiana', 'pechera', 'anilloCobre'),

  lider: {
    nombre: 'Estratega de Odín',
    desc: 'Cada vez que un Sangrado o una Hemorragia hace daño a un enemigo, baja en 1 el cooldown de un movimiento al azar de Ragnar o de un aliado al azar.',
    alDanoDoT: { tipos: ['bleed', 'hemo'], accion: { tipo: 'reducirCooldown', cantidad: 1, azar: true, a: 'aliadoAzarConCooldown' } },
  },
  pasiva: {
    nombre: 'Leyenda Vikinga',
    desc: 'Si un aliado muere cuando Ragnar está muerto, Ragnar revive con 50% de su HP máx. y gana un turno adicional (sin límite de veces).',
    revivirSiMuereAliado: { hp: .50, turnoExtra: true },
  },
  movimientos: [
    {
      categoria: 'basico', nombre: 'Furia Pagana', objetivo: 'enemigo', estilo: 'melee', color: 0x14b8a6,
      pct: .85, escala: 'dano', cd: 0,
      desc: 'Causa 85% con 30% de probabilidad de Sangrado. Si con este ataque el Sangrado se convierte en Hemorragia, Ragnar gana Contraataque (2 rondas).',
      efectos: [
        { accion: { tipo: 'efecto', id: 'bleed', prob: .30 } },
        { cuando: 'final', condicion: { hemorragiasMin: 1 }, accion: { tipo: 'efecto', id: 'counter', dur: 2, a: 'propio' } },
      ],
    },
    {
      categoria: 'especial', nombre: 'Tormenta del Norte', objetivo: 'azar', estilo: 'melee', color: 0x2dd4bf,
      pct: .35, golpes: 4, escala: 'dano', cd: 3,
      desc: 'Golpea 4 veces (35% cada golpe) a enemigos al azar; cada golpe tiene 25% de probabilidad de Sangrado. Si algún Sangrado se convierte en Hemorragia, Ragnar gana un turno extra (máximo 1 por uso).',
      efectos: [
        { accion: { tipo: 'efecto', id: 'bleed', prob: .25 } },
        { cuando: 'final', condicion: { hemorragiasMin: 1 }, accion: { tipo: 'turnoExtra', a: 'propio' } },
      ],
    },
    {
      categoria: 'over', nombre: 'Águila de Sangre', objetivo: 'enemigo', estilo: 'melee', color: 0xb91c1c,
      pct: 1.80, escala: 'dano', cd: 10, cdInicial: 10,
      desc: 'Causa 180%. Si el enemigo (excepto jefes y mini-jefes) queda con menos del 50% de su HP, lo elimina al instante. Si no muere, Ragnar ejecuta 3 veces Tormenta del Norte solo contra enemigos con Sangrado o Hemorragia.',
      efectos: [
        { accion: { tipo: 'eliminarSiHp', hpMenor: .50, texto: '🦅 ¡Águila de Sangre!' } },
        { cuando: 'final', condicion: { objetivoVivo: true }, accion: { tipo: 'usarMovimiento', categoria: 'especial', veces: 3, soloContra: ['bleed', 'hemo'], a: 'propio' } },
      ],
    },
  ],
};
