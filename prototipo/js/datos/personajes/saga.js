import { espacios } from '../reliquias.js';

// Ficha oficial #27 (2026-10-09, ajustada tras la simulación: ~67% de victorias, objetivo 65–75%).
// Control de Confusión y Posesión con doble personalidad: cada mente que manipula le da
// Oscuridad; con 3, su lado malvado (Saga Oscuro) toma el control 4 turnos y luego vuelve. Todo su equipo castiga a los confundidos y poseídos. Las dos formas comparten
// cooldowns. Over: Explosión de Galaxias (25% del HP máx. de cada enemigo × Daño, y el total se reparte otra vez; empieza y se recarga en 7). Líder: Patriarca del Santuario.

const sagaOscuro = {
  nombre: 'Saga Oscuro',
  emoji: '😈', color: '#7c3aed', imagen: 'assets/transformaciones/saga-oscuro.webp',
  base: { hp: 710, dmg: 76, spd: 113 },
  extra: { acc: .20 },
  compartirCooldowns: true,
  pasiva: {
    nombre: 'El Dios Malvado',
    desc: 'Todo su equipo hace +40% de daño a enemigos con Confusión o Posesión, y los golpes de Saga Oscuro +20% más.',
    auraContra: { efecto: ['confuse', 'possess'], pct: .40 },
    bonoContra: { efecto: ['confuse', 'possess'], pct: .20 },
  },
  movimientos: [
    {
      categoria: 'basico', nombre: 'Golpe de Ares', objetivo: 'enemigo', estilo: 'melee', color: 0xa855f7,
      pct: .75, escala: 'dano', cd: 0,
      desc: 'Causa 75% con 50% de probabilidad de Posesión. Si el objetivo ya estaba Poseído, se convierte en Mega Posesión.',
      efectos: [
        { condicion: { objetivoTeniaAntes: 'possess' }, accion: { tipo: 'efecto', id: 'possess', mega: true, prob: .50 } },
        { accion: { tipo: 'efecto', id: 'possess', prob: .50 } },
      ],
    },
    {
      categoria: 'especial', nombre: 'Satán Imperial', objetivo: 'enemigo', estilo: 'ranged', color: 0x6d28d9,
      pct: .85, escala: 'dano', cd: 3,
      desc: 'Causa 85% y con 80% de probabilidad aplica Mega Posesión: el enemigo ataca a sus aliados durante 2 turnos.',
      efectos: [{ accion: { tipo: 'efecto', id: 'possess', mega: true, prob: .80 } }],
    },
    {
      categoria: 'over', nombre: 'Explosión de Galaxias', objetivo: 'todosEnemigos', estilo: 'ranged', color: 0xc084fc,
      cd: 7, pct: 1, escala: 'dano', baseHpObjetivo: { pct: .25, porDano: 1000 },
      desc: 'Ataque devastador a todos los enemigos: a cada uno le causa 25% de su HP máx. (en jefes, su HP de referencia), aumentado por el Daño de Saga (+1% por cada 10 de Daño). Después, todo el daño causado se reparte otra vez al azar entre los enemigos. Cooldown 7 (comparte el de su otra forma).',
      efectos: [{ cuando: 'final', accion: { tipo: 'danoRepartido', base: 'danoCausado', pct: 1, a: 'propio' } }],
    },
  ],
};

export default {
  id: 'saga',
  franquicia: 'Saint Seiya', grupos: ['santos-de-oro'],   // campaña: temas de las etapas
  nombre: 'Saga',
  rol: 'Control', rolSecundario: 'Daño',
  sobres: ['phantom'],
  emoji: '♊', color: '#d4a017', imagen: 'assets/personajes/saga.webp',
  base: { hp: 680, dmg: 62, spd: 108 },
  extra: { acc: .20 },
  slots: espacios('obsidiana', 'pechera', 'anilloCobre'),

  lider: {
    nombre: 'Patriarca del Santuario',
    desc: 'Todos los aliados tienen +20% de Puntería.',
    bonoStat: { acc: .20 },
  },
  pasiva: {
    nombre: 'Dualidad de Géminis',
    desc: 'Todo su equipo hace +40% de daño a enemigos con Confusión o Posesión. Cada vez que Saga aplica Confusión o Posesión gana 1 de Oscuridad 🌑 (máx. 3). Con 3, su lado malvado toma el control: se transforma en Saga Oscuro por 4 turnos (consume la Oscuridad) y luego vuelve. Se puede repetir.',
    auraContra: { efecto: ['confuse', 'possess'], pct: .40 },
    cargasAlAplicar: { efectos: ['confuse', 'possess'], efecto: 'oscuridad', max: 3 },
    transformarConCargas: { efecto: 'oscuridad', cargas: 3, turnos: 4 },
  },
  transformacion: sagaOscuro,
  movimientos: [
    {
      categoria: 'basico', nombre: 'Puño Ilusorio', objetivo: 'enemigo', estilo: 'melee', color: 0xfde68a,
      pct: .65, escala: 'dano', cd: 0,
      desc: 'Causa 65% con 60% de probabilidad de Confusión (2 rondas).',
      efectos: [{ accion: { tipo: 'efecto', id: 'confuse', dur: 2, prob: .60 } }],
    },
    {
      categoria: 'especial', nombre: 'Laberinto de Géminis', objetivo: 'todosEnemigos', estilo: 'ranged', color: 0xfacc15,
      pct: .6, escala: 'dano', cd: 2,
      desc: 'Causa 60% a todos los enemigos con 80% de probabilidad de Confusión (2 rondas) a cada uno.',
      efectos: [{ accion: { tipo: 'efecto', id: 'confuse', dur: 2, prob: .80 } }],
    },
    {
      categoria: 'over', nombre: 'Explosión de Galaxias', objetivo: 'todosEnemigos', estilo: 'ranged', color: 0xfde047,
      cd: 7, cdInicial: 7, pct: 1, escala: 'dano', baseHpObjetivo: { pct: .25, porDano: 1000 },
      desc: 'Ataque devastador a todos los enemigos: a cada uno le causa 25% de su HP máx. (en jefes, su HP de referencia), aumentado por el Daño de Saga (+1% por cada 10 de Daño). Después, todo el daño causado se reparte otra vez al azar entre los enemigos. Empieza con cooldown 7 y se recarga en 7 (comparte el de su otra forma).',
      efectos: [{ cuando: 'final', accion: { tipo: 'danoRepartido', base: 'danoCausado', pct: 1, a: 'propio' } }],
    },
  ],
};
