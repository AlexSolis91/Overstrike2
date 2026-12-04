// Registro universal de SONIDOS. Cada evento del juego tiene un nombre; si ese nombre tiene archivo aquí, suena.
// Los eventos sin archivo quedan en silencio. Para agregar un sonido: copiar el archivo a assets/audio/sfx/ y
// agregar una línea abajo con el nombre del evento.
//
// Opcionales: v (volumen 0–1), dur (segundos máx.; corta con desvanecimiento), var (variación de tono al azar, 0.05 = ±5%),
//             gap (ms mínimos entre repeticiones del mismo sonido), duck (segundos que baja la música mientras suena).
//
// EVENTOS DISPONIBLES
//   Interfaz:     clic (cualquier botón) · elegir · quitar (galería) · listo · abrir · cerrar (paneles) · mensajePrivado · ventisca
//   Movimientos:  melee · lanzar · magia (apoyo) · area · over · fuego (golpe que aplica Quemadura) · disparoHielo (golpe de hielo:
//                 elemento 'hielo' o que aplica Congelación) · disparo (cualquier otro golpe a distancia)
//                 (fuego y disparo suenan cuando sale el efecto visual del disparo)
//   Impactos:     golpe · critico · escudoGolpe (golpe que solo da al Escudo) · efectoDano (daño por efecto) · bloqueo · quiebre (hielo) · esquiva · muerte
//   Curación:     curacion · escudo (Escudo de HP) · robo (robo de HP)
//   Daño por turno: quemadura · veneno · sangrado · solar (Quemadura Solar) · explosion (Bomba)
//   Efectos:      buff · debuff · resistido · limpiar · disipar · aturdir · congelar · silenciar
//   Turnos:       pierdeTurno · pierdeTurnoHielo · turnoExtra · ronda
//   Momentos:     transformacion · revivir · invocacion · invocacionLegendaria · pasiva · lider · sigiloRoto

// Música de fondo (assets/audio/)
// Volumen propio de un archivo (1 = normal), para igualar pistas grabadas más bajas que las demás
export const VOLUMEN_MUSICA = {
  'assets/audio/batalla-2.mp3': 2.5,
  'assets/audio/batalla-3.mp3': 2,
  'assets/audio/jefe-lich-king-arthas.mp3': 2,
  'assets/audio/batalla-4.mp3': 1.4,
  'assets/audio/batalla-5.mp3': .85,
  'assets/audio/batalla-7.mp3': 2,
  'assets/audio/batalla-8.mp3': 2.3,
  'assets/audio/batalla-9.mp3': .85,
  'assets/audio/batalla-11.mp3': .7,
};
export const MUSICA = {
  menu: 'assets/audio/menu.mp3',
  batalla: [                       // temas de partida: en cada partida se elige uno al azar
    'assets/audio/batalla-1.mp3',  // Jinwoo Saves A-Rank Team (Solo Leveling)
    'assets/audio/batalla-2.mp3',  // Battle Theme #2 (Yu-Gi-Oh! Master Duel)
    'assets/audio/batalla-3.mp3',  // Keycard Theme #5 (Yu-Gi-Oh! Master Duel)
    'assets/audio/batalla-4.mp3',  // Kokushibo Theme, Epic Version (Demon Slayer)
    'assets/audio/batalla-5.mp3',  // Akaza vs Giyu & Tanjiro, Infinity Castle (Demon Slayer)
    'assets/audio/batalla-6.mp3',  // Rengoku vs Akaza Final Fight, Epic Cover (Demon Slayer)
    'assets/audio/batalla-7.mp3',  // Solid State Scouter (Dragon Ball Z)
    'assets/audio/batalla-8.mp3',  // Anakin vs. Obi-Wan (Star Wars)
    'assets/audio/batalla-9.mp3',  // Inosuke Theme V2, Epic Version (Demon Slayer)
    'assets/audio/batalla-10.mp3', // Tengen Uzui Theme, Epic Flamboyant Version (Demon Slayer)
    'assets/audio/batalla-11.mp3', // Hikari No Willpower Remake (Dragon Ball GT Final Bout)
  ],
  hordaOrcos: 'assets/audio/horda-orcos.mp3',   // partida del Modo Horda (Orcos): Epic Music Mix Orcs (WoW)
  jefeLichKing: 'assets/audio/jefe-lich-king-arthas.mp3',   // Jefe de Raid Lich King: Arthas, My Son (World of Warcraft)
  victoria: 'assets/audio/victoria.mp3',
  derrota: 'assets/audio/derrota.mp3',
};

const sfx = n => `assets/audio/sfx/${n}.mp3`;
export const SONIDOS = {
  clic:                 { archivo: sfx('boton-ps4'), v: .8, gap: 30 },
  ventisca:             { archivo: sfx('ventisca'), v: .9, gap: 1500 },   // tormenta de nieve del campo (Jefe de Raid)
  mensajePrivado:       { archivo: sfx('mensaje-privado'), v: 1, gap: 800 },   // recibir un chat privado
  golpe:                { archivo: sfx('golpe'), v: .85, var: .05, gap: 35 },
  critico:              { archivo: sfx('critico'), v: 1, var: .03, gap: 150 },  // bate de home run (2.1 s)
  escudoGolpe:          { archivo: sfx('golpe'), v: .55, var: .05, gap: 35 },
  curacion:             { archivo: sfx('curacion'), v: .85, gap: 120 },
  escudo:               { archivo: sfx('escudo'), v: .9, gap: 120 },
  limpiar:              { archivo: sfx('limpiar'), v: .9, gap: 150 },              // luz (spell-basic-light): al limpiar a un personaje
  robo:                 { archivo: sfx('robo'), v: .9, gap: 150 },                 // energía (b-cast-energy): Robar HP, con la estela de partículas
  quemadura:            { archivo: sfx('quemadura'), v: .9, gap: 60 },
  fuego:                { archivo: sfx('fuego'), v: .9, gap: 120 },                // bola de fuego (spell-fireball, 2.7 s)
  disparoHielo:         { archivo: sfx('disparo-hielo'), v: .9, var: .03, gap: 120 }, // ráfaga de hielo (ice-blast-2)
  disparo:              { archivo: sfx('disparo'), v: .85, var: .04, gap: 120 },   // swoosh (swoosh-of-fireball-3, 2 s)
  veneno:               { archivo: sfx('veneno'), v: .9, dur: 1.6, gap: 60 },
  explosion:            { archivo: sfx('explosion'), v: .9, dur: 2.4, gap: 150 },   // Bomba (minecraft-explosion): solo la 1.ª de las 3 explosiones del archivo
  congelar:             { archivo: sfx('hielo'), v: .9 },
  pierdeTurnoHielo:     { archivo: sfx('hielo'), v: .9 },
  over:                 { archivo: sfx('over'), v: 1, duck: 2.4 },
  transformacion:       { archivo: sfx('transformacion'), v: 1, duck: 2.6 },
  revivir:              { archivo: sfx('revivir'), v: 1, duck: 3.4 },          // invocación de luz (Yu-Gi-Oh! Master Duel, 3.7 s)
  invocacion:           { archivo: sfx('invocacion'), v: .85 },
  invocacionLegendaria: { archivo: sfx('invocacion'), v: 1, duck: 1.6 },
};
