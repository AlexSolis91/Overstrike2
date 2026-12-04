import { espacios } from '../reliquias.js';

// Ficha oficial del usuario (2026-12-04). Inosuke Hashibira (Kimetsu no Yaiba): se lanza solo contra los enemigos cada vez que
// alguien los hace sangrar, aturde a los que sangran y su Over multiplica el daño contra Sangrado (×2) y Hemorragia (×4).
export default {
  id: 'inosuke',
  franquicia: 'Kimetsu no Yaiba', grupos: ['guerreros'],   // campaña: temas de las etapas
  nombre: 'Inosuke',
  rol: 'Daño', rolSecundario: 'Control',
  sobres: ['bloodline'],
  emoji: '🐗', color: '#60a5fa', imagen: 'assets/personajes/inosuke.webp',
  base: { hp: 700, dmg: 74, spd: 112 },
  slots: espacios('obsidiana', 'pechera', 'anilloCobre'),

  lider: null,
  pasiva: {
    nombre: 'Rey de la Montaña',
    desc: 'Recibe solo 50% del daño de los golpes críticos. Cada vez que un enemigo recibe Sangrado o Hemorragia (de cualquier fuente), Inosuke ejecuta Embestida del Cerdo sobre un enemigo al azar, con todos sus efectos (sin límite; no si está aturdido, congelado o poseído).',
    reduccionCriticos: .50,
    gatillo: 'alEnemigoRecibeEfecto', filtro: { efectos: ['bleed', 'hemo'] }, sinControl: true,
    accion: { tipo: 'usarMovimiento', categoria: 'basico', despues: true, a: { azar: 1 } },
  },
  movimientos: [
    {
      categoria: 'basico', nombre: 'Embestida del Cerdo', objetivo: 'enemigo', estilo: 'melee', color: 0x60a5fa,
      pct: .95, escala: 'dano', cd: 0,
      desc: 'Causa 95%. Si el objetivo tiene Sangrado o Hemorragia, 40% de probabilidad de Aturdimiento. Si es crítico, +2 turnos de cooldown al Especial o al Over del objetivo (al azar).',
      efectos: [
        { condicion: { objetivoTeniaAntes: ['bleed', 'hemo'] }, accion: { tipo: 'efecto', id: 'stun', prob: .40 } },
        { cuando: 'critico', accion: { tipo: 'sumarCooldown', cantidad: 2, categorias: ['especial', 'over'], a: 'objetivo' } },
      ],
    },
    {
      categoria: 'especial', nombre: 'Perforar y Extraer', objetivo: 'enemigo', estilo: 'melee', color: 0x93c5fd,
      pct: 1.20, escala: 'dano', cd: 4,
      desc: 'Causa 120%, disipa todos los buffs del objetivo y le aplica Bloquear Buffs y Miedo (2 rondas). Si el objetivo tenía Sangrado o Hemorragia, Inosuke gana un turno adicional.',
      efectos: [
        { accion: { tipo: 'disipar', sinTirada: true } },
        { accion: { tipo: 'efecto', id: 'blockBuffs', dur: 2 } },
        { accion: { tipo: 'efecto', id: 'fear', dur: 2 } },
        { cuando: 'final', condicion: { algunGolpeadoTenia: ['bleed', 'hemo'] }, accion: { tipo: 'turnoExtra', a: 'propio' } },
      ],
    },
    {
      categoria: 'over', nombre: 'Corte Ondulante Divino', objetivo: 'enemigo', estilo: 'melee', color: 0x2563eb,
      pct: 1.50, escala: 'dano', cd: 5, cdInicial: 5,
      bonoContra: [{ efecto: 'bleed', pct: 1 }, { efecto: 'hemo', pct: 3 }],
      sobrante: { contra: ['bleed', 'hemo'] },
      desc: 'Causa 150%: ×2 si el objetivo tiene Sangrado y ×4 si tiene Hemorragia. Si lo elimina, el daño sobrante pasa a otro enemigo con Sangrado o Hemorragia (si no hay, se pierde).',
      efectos: [],
    },
  ],
};
