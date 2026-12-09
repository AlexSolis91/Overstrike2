// Novedades del juego ("Qué cambió"): la más reciente PRIMERO. Al entrar, si el jugador no ha visto la primera, se le muestra.
// Agregar una entrada nueva arriba con cada publicación que cambie algo que el jugador note (reglas, campeones, pantallas).
// tipo: 'nuevo' (contenido nuevo), 'cambio' (reglas o balance), 'mejora' (interfaz / arreglos)
export const NOVEDADES = [
  {
    id: '2026-12-09', fecha: '9 de diciembre de 2026', titulo: 'Luke Skywalker: Proyección Astral',
    cambios: [
      { tipo: 'cambio', texto: '🟢 Proyección Astral (Over de Luke): 75% de probabilidad de ganar Provocación y 75% de ganar Mega Provocación. Con Provocación es inmune al daño y debuffs de los ataques de un solo golpe; con Mega Provocación, a los de área (el daño por turno sí le afecta). Las formas que da a sus aliados ahora suman un extra: Djem So ataca al instante, Soresu duplica el Bloqueo y Ataru gana Anticipar.' },
    ],
  },
  {
    id: '2026-12-08', fecha: '8 de diciembre de 2026', titulo: 'Modo Práctica',
    cambios: [
      { tipo: 'nuevo', texto: '🎯 Nuevo modo Práctica (en lugar de Multijugador): arma tu equipo o carga uno guardado y pelea contra la defensa de Arena de un jugador al azar, controlada por la IA. Sirve para probar tus equipos: no da recompensas ni cuenta para la Arena ni las misiones.' },
    ],
  },
  {
    id: '2026-12-04d', fecha: '4 de diciembre de 2026', titulo: 'Nueva música de batalla',
    cambios: [
      { tipo: 'mejora', texto: '🎵 8 temas de batalla nuevos (Demon Slayer, Dragon Ball y Star Wars): ahora hay 11 y en cada partida suena uno al azar.' },
    ],
  },
  {
    id: '2026-12-04c', fecha: '4 de diciembre de 2026', titulo: 'Menú reorganizado',
    cambios: [
      { tipo: 'mejora', texto: '🧭 Los botones del menú (Tienda, Colección, Estadísticas, Misiones, Novedades, Perfil, Pantalla completa y Sonido) ahora están arriba a la derecha, junto a la campana. La ventanita de la Horda en segundo plano ya no tapa nada: en PC va abajo a la derecha y en celular es una pastilla arriba al centro.' },
    ],
  },
  {
    id: '2026-12-04b', fecha: '4 de diciembre de 2026', titulo: 'Horda en segundo plano',
    cambios: [
      { tipo: 'mejora', texto: '⬇️ Horda en segundo plano: durante la Horda toca «Segundo plano» y tu equipo sigue peleando solo mientras abres sobres, revisas tu colección o juegas Campaña, Partida rápida, el Jefe de Raid o la Arena contra Defensas. Una ventanita en la esquina muestra la oleada, la vida de tu equipo y tu botín; toca «Ver» para volver a la batalla o «Retirarse» para cobrar. Mientras corre no se puede jugar la Arena en vivo ni desafíos.' },
    ],
  },
  {
    id: '2026-12-04', fecha: '4 de diciembre de 2026', titulo: 'Inosuke',
    cambios: [
      { tipo: 'nuevo', texto: '🐗 Nuevo campeón: Inosuke (Daño · Control), en el sobre Bloodline Awakening. Recibe la mitad del daño de los críticos, se lanza solo contra los enemigos cada vez que alguien los hace sangrar y su Over hace ×2 de daño a quien tiene Sangrado y ×4 a quien tiene Hemorragia.' },
    ],
  },
  {
    id: '2026-12-03', fecha: '3 de diciembre de 2026', titulo: 'Nakime',
    cambios: [
      { tipo: 'nuevo', texto: '🪕 Nuevo campeón: Nakime (Control · Support), en el sobre Phantom of Chaos. Los ataques de un objetivo y multigolpe no le hacen daño mientras viva un aliado, hace que los enemigos se ataquen entre sí e intercambia el HP de ambos equipos.' },
    ],
  },
  {
    id: '2026-12-02', fecha: '2 de diciembre de 2026', titulo: 'Ragnar Lothbrok',
    cambios: [
      { tipo: 'nuevo', texto: '🪓 Nuevo campeón: Ragnar Lothbrok (Daño · DoTer), en el sobre Bloodline Awakening. Hace sangrar a sus enemigos, revive si cae un aliado mientras él está muerto y remata con el Águila de Sangre a quien quede con menos del 50% de HP.' },
    ],
  },
  {
    id: '2026-11-24', fecha: '24 de noviembre de 2026', titulo: 'Campo de la Horda',
    cambios: [
      { tipo: 'mejora', texto: '🔥 Horda de Orcos: las batallas ahora se pelean sobre un campo de brasas en movimiento.' },
    ],
  },
  {
    id: '2026-11-21c', fecha: '21 de noviembre de 2026', titulo: 'Explosión de Galaxias',
    cambios: [
      { tipo: 'cambio', texto: '♊ Saga: su Over Explosión de Galaxias ahora causa a cada enemigo 25% de su HP máx. (en jefes, su HP de referencia), aumentado por el Daño de Saga (+1% por cada 10 de Daño), y después reparte otra vez todo el daño causado al azar entre los enemigos. Ya no tiene el +30% contra Confusión o Posesión; empieza y se recarga en 7. Cambia igual en Saga Oscuro.' },
    ],
  },
  {
    id: '2026-11-21b', fecha: '21 de noviembre de 2026', titulo: 'Pain renovado',
    cambios: [
      { tipo: 'cambio', texto: '🌀 Pain cambia su kit. Líder: al inicio de cada ronda limpia 3 debuffs del equipo y se cura 10% por cada uno. Caminos más fuertes: Deva da Reflejar 2 rondas, Asura +50% de daño, Humano disipa todos los buffs enemigos, Preta les quita 5% de HP máx. a los golpeados y Pain lo gana, y Naraka cura 40%.' },
      { tipo: 'cambio', texto: '🌀 Nuevo Especial, Rinne Tensei no Jutsu: revive a un aliado caído con 50% de HP, limpia a Pain y le da Escudo Sagrado. Su Over ahora es Shinra Tensei: 200% a todos con 50% de Mega Aturdimiento; quien no lo recibe provoca 30% de su HP máx. repartido al azar entre todo su equipo.' },
    ],
  },
  {
    id: '2026-11-21', fecha: '21 de noviembre de 2026', titulo: 'Hielo y estrellas',
    cambios: [
      { tipo: 'mejora', texto: '❄️ Congelación: la carta queda encerrada en un bloque de hielo (más grueso con Mega Congelación). Al romper una capa de la Mega el hielo se agrieta, al romper la última estalla en pedazos, y si te lo limpian se derrite.' },
      { tipo: 'mejora', texto: '💫 Aturdimiento: las estrellas giran sobre la carta mientras dure (doradas con Mega Aturdimiento). Al perder el turno ya no sale el texto: la carta se sacude, las estrellas giran fuerte y, si estaba congelada, su hielo estalla. El Silencio muestra un 🔇 que vibra.' },
    ],
  },
  {
    id: '2026-11-20b', fecha: '20 de noviembre de 2026', titulo: 'Over listo',
    cambios: [
      { tipo: 'mejora', texto: '☀️ Cuando el Over de tu campeón está listo, su botón brilla con un borde de luz solar y late con una onda dorada; el turno en que se carga da un destello para que no se te pase.' },
    ],
  },
  {
    id: '2026-11-20', fecha: '20 de noviembre de 2026', titulo: 'Nuevo campeón: Goku Black',
    cambios: [
      { tipo: 'nuevo', texto: '🌹 Goku Black (Daño · DoTer), en Bloodline Awakening: al recibir daño puede reiniciar sus cooldowns y ganar un turno extra, y sus Bombas pegan más mientras menos HP tenga. Su Lazo Divino reparte 5 golpes entre hasta 3 enemigos sembrando Bombas (si el último golpe es crítico, estallan al doble), y su Guadaña Divina castiga a quien tiene Provocación, anula las transformaciones enemigas y desata otro Lazo Divino si alguien ya tenía Bomba o Sangrado.' },
    ],
  },
  {
    id: '2026-11-19b', fecha: '19 de noviembre de 2026', titulo: 'Ajuste de oro en la Horda',
    cambios: [
      { tipo: 'cambio', texto: '🪙 Horda: el oro por oleada baja 20% (480 en la oleada 1, +72 por oleada; ×3 mini-jefe, ×5 jefe) y el oro de los premios de primera vez pasa a 8,000 / 16,000 / 32,000. Trofeos, vales, reliquias y Polvo Estelar no cambian.' },
    ],
  },
  {
    id: '2026-11-19', fecha: '19 de noviembre de 2026', titulo: 'Ajuste de Bombas',
    cambios: [
      { tipo: 'cambio', texto: '💣 Bombas: un campeón puede tener como máximo 2 a la vez (antes 3); los jefes aguantan hasta 5. El daño de cada Bomba no cambia.' },
      { tipo: 'cambio', texto: '💥 En un mismo ataque, a cada enemigo solo le pueden estallar tantas Bombas como su máximo (2, o 5 a un jefe). Las que sobren se quedan puestas para después.' },
    ],
  },
  {
    id: '2026-11-18', fecha: '18 de noviembre de 2026', titulo: 'Repeticiones y Arena en vivo',
    cambios: [
      { tipo: 'mejora', texto: '▶ En las repeticiones siempre ves tu equipo abajo: si te atacaron, tu Defensa aparece abajo y el atacante arriba.' },
      { tipo: 'mejora', texto: '⚡ La placa con tu nombre y tu Poder ahora va centrada, justo debajo de tus cartas.' },
      { tipo: 'cambio', texto: '⚔️ Arena en vivo: los combates entre dos jugadores ya guardan el resultado y dan sus puntos, y no vuelve a emparejarte con un rival que ya se desconectó.' },
    ],
  },
  {
    id: '2026-11-17c', fecha: '17 de noviembre de 2026', titulo: 'Nuevo campeón: Tirion Fordring',
    cambios: [
      { tipo: 'nuevo', texto: '⚜️ Tirion Fordring, Alto Señor de la Cruzada Argenta (Soporte · Daño), en Sacred Aegis: su Luz del Alba daña a todos los enemigos y cura a cada aliado el daño total; protege con Escudo Sagrado y Protección; Una Luz en la Oscuridad revive a un aliado y elimina a un enemigo que haya revivido. Como líder, las curaciones de su equipo pueden dar Escudo Sagrado y quien ataca con él se cura. Si cae todo su equipo, levanta a los caídos con su Over 4 veces seguidas.' },
    ],
  },
  {
    id: '2026-11-17b', fecha: '17 de noviembre de 2026', titulo: 'Nuevo campeón: Blast',
    cambios: [
      { tipo: 'nuevo', texto: '🌌 Blast, Clase S Rango 1 (Daño · Control), en Legendary Warriors: llega al rescate de cada aliado que queda con 30% de HP o menos (Escudo del 50% de su HP máx.), gana un turno extra cada vez que un enemigo usa su Especial o su Over (máx. 3 por ronda), reúne Cubos de Dios para su Colapso Gravitacional (+35% de daño cada uno) y con su Agujero Dimensional puede desviar un Over enemigo hacia otro enemigo.' },
    ],
  },
  {
    id: '2026-11-17', fecha: '17 de noviembre de 2026', titulo: 'Notificaciones, perfil y Poder',
    cambios: [
      { tipo: 'nuevo', texto: '🔔 Notificaciones: cuando alguien ataca tu Defensa aparece un aviso abajo a la derecha (si resistió o cayó, y ante quién). En la 🔔 del menú está el registro con tus ataques recibidos, recompensas y cambios de liga.' },
      { tipo: 'nuevo', texto: '▶ Repeticiones: mira cómo atacaron tu Defensa desde las notificaciones o desde la pestaña Defensas de la Arena.' },
      { tipo: 'nuevo', texto: '👤 Perfil de Arena: toca el nombre de un jugador para ver su liga, victorias y derrotas, mejor récord, títulos y su Poder de equipo.' },
      { tipo: 'nuevo', texto: '⚡ Poder: cada equipo muestra su Poder (sube con estrellas y reliquias). En la batalla ves el Poder de la Defensa rival bajo su nombre y el de tu Ataque bajo el tuyo.' },
    ],
  },
  {
    id: '2026-11-16c', fecha: '16 de noviembre de 2026', titulo: 'Nuevo campeón: Garou',
    cambios: [
      { tipo: 'nuevo', texto: '🐺 Garou, el Cazador de Héroes (Daño), en Legendary Warriors: caza a Saitama (o al enemigo más fuerte) como su Rival y despierta con cada golpe que recibe y cada Over que ve. Con 5 de Despertar, o la primera vez que caería, se transforma para siempre en 🌌 Garou Cósmico: inmune a Control, gana un turno extra, copia los Over enemigos (+150% de Daño esa ronda) y desata la Fisión Nuclear Cósmica.' },
      { tipo: 'cambio', texto: '✨ Un turno extra ganado durante el turno de otro (por ejemplo, al transformarse por un golpe) ahora se juega en cuanto termina ese turno.' },
    ],
  },
  {
    id: '2026-11-16b', fecha: '16 de noviembre de 2026', titulo: 'Nuevo campeón: Saitama',
    cambios: [
      { tipo: 'nuevo', texto: '👊 Saitama, el Calvo con Capa (Daño antitanque), en Legendary Warriors: +200% de daño contra enemigos con Provocación, golpes que quitan un % del HP máx. del objetivo, Golpes Normales Consecutivos que lo hacen más fuerte y un Golpe Serio devastador contra quien está casi intacto. Inmune a debuffs, pero sin ninguna protección.' },
    ],
  },
  {
    id: '2026-11-16', fecha: '16 de noviembre de 2026', titulo: 'Nuevo campeón: Darkseid',
    cambios: [
      { tipo: 'nuevo', texto: '👁️ Darkseid, el tirano de Apokolips (Tanque · Daño), en Phantom of Chaos: Mega Provocación permanente, se escuda antes de cada ataque de área enemigo, sus Rayos Omega rebotan sobre los enemigos que deja con poco HP y la Ecuación de la Anti-Vida posee al equipo rival y lo hace más fuerte. Líder: un buff al azar a cada aliado cada ronda y absorbe el HP máx. de los aliados caídos.' },
    ],
  },
  {
    id: '2026-11-14d', fecha: '14 de noviembre de 2026', titulo: 'Construcción de Equipos y buscador',
    cambios: [
      { tipo: 'nuevo', texto: '🛠️ Construcción de Equipos (menú principal): arma hasta 20 equipos con tus campeones, ponles nombre y guárdalos. Toca un campeón para ver sus estadísticas, habilidades y reliquias, y cámbiale las reliquias ahí mismo.' },
      { tipo: 'nuevo', texto: '📂 Cargar Equipo: en la selección de cualquier modo pon uno de tus equipos guardados de un toque. Con 💾 Guardar guardas el equipo que acabas de armar.' },
      { tipo: 'mejora', texto: '🔍 Buscador por nombre en la Colección y al elegir campeones (sin importar acentos ni mayúsculas).' },
    ],
  },
  {
    id: '2026-11-14c', fecha: '14 de noviembre de 2026', titulo: 'Nuevos íconos: Aura Gélida y Reflejar',
    cambios: [
      { tipo: 'mejora', texto: '💠 El buff Aura Gélida tiene nuevo ícono.' },
      { tipo: 'mejora', texto: '🪞 Espejismo ahora se llama Reflejar y tiene nuevo ícono (funciona igual).' },
    ],
  },
  {
    id: '2026-11-14', fecha: '14 de noviembre de 2026', titulo: 'Nuevo campeón: Thestalos',
    cambios: [
      { tipo: 'nuevo', texto: '☀️ Thestalos, el guardián del portal (Tanque · DoTer de Quemadura), en Sacred Aegis: Provocación y Asistir permanentes, crece en HP cuando lo atacan enemigos quemados y su Over crece con cada uso. Líder: +10% Daño DoT y +15% Puntería a su equipo.' },
      { tipo: 'nuevo', texto: '⚜️ Nuevo buff Escudo Sagrado: bloquea los próximos 2 golpes enemigos (ni daño ni efectos).' },
    ],
  },
  {
    id: '2026-11-13f', fecha: '13 de noviembre de 2026', titulo: 'Doctor Doom: Castigo del Dios Emperador',
    cambios: [
      { tipo: 'cambio', texto: 'Doctor Doom: cada golpe que recibe da un Escudo del 25% de su HP máx. al aliado más herido (ahora sin límite por ronda y dura 2 rondas).' },
      { tipo: 'cambio', texto: 'Su Over ahora se llama Castigo del Dios Emperador: al final libera todo el daño que absorbieron los Escudos de su equipo sobre un enemigo al azar (ignora Armadura).' },
      { tipo: 'cambio', texto: 'Fervor Místico suma el 30% de su Escudo actual (antes 10%).' },
    ],
  },
  {
    id: '2026-11-13e', fecha: '13 de noviembre de 2026', titulo: 'Nueva campeona: Padmé Amidala',
    cambios: [
      { tipo: 'nuevo', texto: '👑 Padmé Amidala (Soporte · Control), en Legendary Warriors: cura y limpia a sus aliados, devuelve los debuffs que limpia a los enemigos, confunde a quien recibe buffs y su Over adelanta los turnos de su equipo y atrasa los del rival. Líder: los ataques de su equipo pueden confundir.' },
    ],
  },
  {
    id: '2026-11-13d', fecha: '13 de noviembre de 2026', titulo: 'Muzan: Forma Final con toda su vida',
    cambios: [
      { tipo: 'cambio', texto: 'Muzan Kibutsuji: la primera vez que va a caer despierta su Forma Final con el 100% de su HP (antes 15%).' },
    ],
  },
  {
    id: '2026-11-13c', fecha: '13 de noviembre de 2026', titulo: 'Horda: jefes más resistentes al daño por %',
    cambios: [
      { tipo: 'cambio', texto: 'En la Horda, el daño por % de HP (Bombas, Veneno, Sangrado, Quemadura y similares) contra jefes y mini jefes se calcula sobre un HP de referencia: el HP base del jefe × (oleada ÷ 20). Ejemplo: Kargalgan, 2,000 en la oleada 20 y 4,000 en la 40.' },
      { tipo: 'cambio', texto: 'Los orcos normales no cambian: ahí los equipos de DoT siguen haciendo todo su daño.' },
    ],
  },
  {
    id: '2026-11-13b', fecha: '13 de noviembre de 2026', titulo: 'Reducción de Daño e íconos nuevos',
    cambios: [
      { tipo: 'cambio', texto: 'El debuff Agotar ahora se llama Reducción de Daño y tiene ícono nuevo (una espada roja). Funciona igual: −15% de Daño.' },
      { tipo: 'mejora', texto: 'Íconos nuevos: el buff Fortaleza ahora es un casco de caballero y el debuff Miedo una calabaza 🎃.' },
    ],
  },
  {
    id: '2026-11-13', fecha: '13 de noviembre de 2026', titulo: 'Estrellas para equipar reliquias',
    cambios: [
      { tipo: 'cambio', texto: 'Ahora cada rareza de reliquia pide una estrella más: Común 1★, Rara 2★, Especial 3★, Épica 4★ y Legendaria 5★.' },
      { tipo: 'cambio', texto: 'Las reliquias que tus campeones ya no pueden usar volvieron a tu inventario. Las demás siguen equipadas.' },
      { tipo: 'mejora', texto: 'Primeros pasos: "Asciende un campeón a 1★" ahora va antes de "Equipa una reliquia".' },
    ],
  },
  {
    id: '2026-11-12', fecha: '12 de noviembre de 2026', titulo: 'Primeros pasos, ayuda de Thestalos y fusión rápida',
    cambios: [
      { tipo: 'nuevo', texto: '🧭 Primeros pasos: objetivos para empezar (Campaña, reliquias, ascender, Horda, Raid y Arena), cada uno con premio. Búscalo en el menú.' },
      { tipo: 'nuevo', texto: '❓ Botón de ayuda: en cada pantalla, Thestalos te vuelve a explicar cómo funciona. Ahora también explica la ficha de campeón (ascender, estrellas moradas y Polvo Estelar, espacios y desfragmentar) y las reliquias (descomponer, fusionar y mejorar).' },
      { tipo: 'nuevo', texto: '🎟️ El tutorial ahora te enseña la Guía de efectos en la primera batalla y te regala un Vale de sobre para abrir tu primer Unbreakable Force.' },
      { tipo: 'mejora', texto: '⚡ Reliquias → Fusionar: filtra Comunes, Raras o Especiales y toca "10 de menor calidad" para elegir de golpe las 10 peores (sin equipadas ni con candado). Puedes seguir eligiéndolas una por una si prefieres.' },
    ],
  },
  {
    id: '2026-11-11c', fecha: '11 de noviembre de 2026', titulo: 'Tutorial con Thestalos',
    cambios: [
      { tipo: 'nuevo', texto: '🛡️ Thestalos, Guardián del Portal, ahora guía a los jugadores nuevos: Starter Pack, una primera batalla explicada paso a paso y un recorrido por todo el menú. Al terminarlo regala 50,000 de oro y 3 Runas de Portal (una vez por cuenta).' },
      { tipo: 'nuevo', texto: '🎓 La primera vez que entras a la Campaña, la Horda, el Jefe de Raid, la Arena, la Tienda, la Colección o las Misiones, Thestalos te explica cómo funciona. Puedes repetir el tutorial desde tu perfil (👤).' },
    ],
  },
  {
    id: '2026-11-11b', fecha: '11 de noviembre de 2026', titulo: 'Formas de Luke y tienda de la Horda',
    cambios: [
      { tipo: 'mejora', texto: '🟢 Luke: la forma que eliges (Djem So, Soresu o Ataru) ahora dura una ronda completa, hasta su siguiente turno, aunque Luke actúe último en la ronda. Al elegir una nueva, reemplaza a la anterior.' },
      { tipo: 'cambio', texto: '🏅 Tienda de la Horda: las reliquias Raras ahora cuestan 100 Trofeos (antes 60) y las Especiales 400 (antes 300). Las Comunes ya no se venden.' },
    ],
  },
  {
    id: '2026-11-11', fecha: '11 de noviembre de 2026', titulo: 'Nueva transformación: Dark Wukong',
    cambios: [
      { tipo: 'nuevo', texto: '🔥 Wukong: cada vez que revive tiene 30% de probabilidad de volver como Dark Wukong (Transformación Sombría). Al transformarse da Mega Aturdimiento a hasta 3 enemigos al azar (siempre entra) y causa daño triple con todos sus movimientos. Si Dark Wukong cae, vuelve a ser Wukong y al revivir se tira de nuevo.' },
    ],
  },
  {
    id: '2026-11-10c', fecha: '10 de noviembre de 2026', titulo: 'Nuevo campeón: Luke Skywalker',
    cambios: [
      { tipo: 'nuevo', texto: '🟢 Luke Skywalker, el Último Jedi (Tanque · Soporte), en el sobre Legendary Warriors. Duplica su Bloqueo y, al inicio de cada turno, eliges su forma: Djem So (Letalidad y Frenesí), Soresu (Fortaleza y Escudo) o Ataru (Celeridad y Esquivar). Cura, limpia debuffs y castiga por cada uno, y su Proyección Astral lo vuelve inmune mientras da formas a todo el equipo. Como líder, cada debuff que reciben tus aliados les sube +5% de HP máx.' },
      { tipo: 'mejora', texto: '🟢 Luke: los buffs de la forma que eliges (Djem So, Soresu o Ataru) se aplican en cuanto la eliges, antes de escoger su movimiento.' },
      { tipo: 'nuevo', texto: '✨ Buffs nuevos: 🪨 Fortaleza (+20% Armadura), 🌀 Esquivar (50% de esquivar cada golpe) y 🎯 Mega Provocación (los ataques de área enemigos solo lo alcanzan a él).' },
    ],
  },
  {
    id: '2026-11-10b', fecha: '10 de noviembre de 2026', titulo: 'Nuevo campeón: Obi-Wan Kenobi',
    cambios: [
      { tipo: 'nuevo', texto: '🛡️ Obi-Wan Kenobi, Maestro del Soresu (Tanque · Control), en el sobre Legendary Warriors. Contraataque y Provocación permanentes; cada golpe que recibe le da Soresu (+Armadura y +Bloqueo). Su Especial escuda a todo el equipo y le sube el HP máx., y su Over consume el Soresu para aturdir. Como líder (General Kenobi), su equipo recibe −15% de daño y, cada vez que bloquea, todos bajan el cooldown de un movimiento.' },
    ],
  },
  {
    id: '2026-11-10', fecha: '10 de noviembre de 2026', titulo: 'Espacios de reliquias solo con oro',
    cambios: [
      { tipo: 'cambio', texto: '💎 Los espacios extra de reliquias (Arma 2, Equipación 2 y Accesorio 2) ahora solo se abren con oro: 100,000 / 500,000 / 1,000,000. Ya no se pagan con copias del campeón; úsalas para ascender o desfragmentar.' },
    ],
  },
  {
    id: '2026-11-08c', fecha: '8 de noviembre de 2026', titulo: 'Horda por temporadas y Ticket Dorado',
    cambios: [
      { tipo: 'nuevo', texto: '🏆 Horda: ahora hay récord de temporada (dura lo mismo que la temporada de la Arena) y récord histórico. Todos los récords empezaron de cero y las partidas abiertas se cerraron (te devolvimos su Runa de Portal). Los premios de "Primera vez" se conservan.' },
      { tipo: 'nuevo', texto: '🎫 Ticket Dorado: abre gratis un sobre Relics of Power. Al cerrar cada temporada, los jugadores con récord en la Horda ganan Tickets según su puesto: 1º 10, 2º 8, 3º 6, 4º–10º 4, 11º–25º 3, 26º–50º 2 y el resto 1.' },
      { tipo: 'cambio', texto: '🎯 La misión "Supera la ronda 30 contra el Jefe de Raid" ahora da 1 Ticket Dorado (antes no daba el sobre que prometía).' },
      { tipo: 'cambio', texto: '⚡ Horda: cada 3 oleadas, cada enemigo sube +1 o +2 (al azar) su Velocidad base.' },
      { tipo: 'cambio', texto: '⚔️ Iori y Scorpion: su contraataque ahora es el buff Contraataque (como Anakin): responden con su Básico a cada ataque enemigo, sin límite por ronda. Scorpion ya no necesita que el atacante tenga Quemadura.' },
    ],
  },
  {
    id: '2026-11-08b', fecha: '8 de noviembre de 2026', titulo: 'Jefe de Raid: un ataque por campeón al día',
    cambios: [
      { tipo: 'cambio', texto: '👑 Jefe de Raid: cada campeón puede atacar al jefe una sola vez por día, en cualquier dificultad. Los que ya atacaron aparecen bloqueados 🔒 al armar tu equipo y vuelven a estar listos al cerrar el día. ¡Desarrolla varios equipos!' },
      { tipo: 'mejora', texto: '🛒 Tienda más limpia: los sobres ya no muestran cuántos campeones tienen (salvo Unbreakable Force), y Relics of Power ya no muestra el conteo de sobres.' },
    ],
  },
  {
    id: '2026-11-08', fecha: '8 de noviembre de 2026', titulo: 'Corrección del Jefe de Raid',
    cambios: [
      { tipo: 'mejora', texto: '🔎 Colección: cada campeón muestra en qué sobres sale (Obtención, con la imagen de cada sobre), y al revisar una reliquia para equipar ves qué campeón la tiene puesta.' },
      { tipo: 'mejora', texto: '🔒 ¿Te falta un campeón? Pasa el cursor sobre él en la Colección (o tócalo en el celular) para ver en qué sobres sale.' },
      { tipo: 'mejora', texto: '🛠️ Corregimos un error por el que algunos ataques al Jefe de Raid se registraban con 0 de daño: el servidor repetía la batalla y, en ciertas jugadas al azar (como a quién revive Edo Tensei), le salía distinta que en tu pantalla. Si te pasó, avísale al administrador.' },
    ],
  },
  {
    id: '2026-11-07d', fecha: '7 de noviembre de 2026', titulo: 'Legendary Warriors y sobres reacomodados',
    cambios: [
      { tipo: 'nuevo', texto: '⚔️ Legendary Warriors: el sobre de los héroes y guerreros legendarios (Goku, Vegeta, Naruto, He-Man, Superman, Gojō, Broly y más).' },
      { tipo: 'cambio', texto: '🎴 Sobres reacomodados: Phantom of Chaos queda con sus 17 campeones más oscuros; los de Veneno, Quemadura y Congelación se encuentran en sus sobres. Iori, Sasuke, Superman, Yorichi, Escanor y Marik se suman a Lords of the Flames y Blazing Legion. Todos los campeones tienen ya su sobre.' },
    ],
  },
  {
    id: '2026-11-07c', fecha: '7 de noviembre de 2026', titulo: 'Sobres temáticos y 3 sobres nuevos',
    cambios: [
      { tipo: 'cambio', texto: '🎴 Cada sobre temático ahora da solo campeones de su tema: si buscas a un campeón, ve a su sobre. Unbreakable Force sigue dando campeones de todos los sobres.' },
      { tipo: 'nuevo', texto: '🔥 Lords of the Flames, ❄️ Winter Storm y 🧪 Toxic Nightmare: sobres de Quemadura, Congelación y Veneno, con los campeones de los Starter Packs.' },
    ],
  },
  {
    id: '2026-11-07b', fecha: '7 de noviembre de 2026', titulo: 'Anakin Skywalker y Lord Vader',
    cambios: [
      { tipo: 'nuevo', texto: '⚔️ Anakin Skywalker (Daño) llega a los sobres Unbreakable Force y Phantom of Chaos: con Asistir y Contraataque responde con Djem So a todo, junta marcas de Héroe Caído y, con 30, se convierte para siempre en Lord Vader, que domina con Miedo, Aturdimiento y la Ejecución de la Orden 66.' },
    ],
  },
  {
    id: '2026-11-07', fecha: '7 de noviembre de 2026', titulo: 'Sukuna, el Rey de las Maldiciones',
    cambios: [
      { tipo: 'nuevo', texto: '👹 Sukuna (Daño · DoTer) llega a los sobres Bloodline Awakening y Phantom of Chaos: Desmantelar hace sangrar, Partir convierte el Sangrado en Hemorragia y su Expansión de Dominio, el Santuario Malévolo, corta a todos los enemigos cada ronda. Como líder, su equipo se cura cada vez que cae un enemigo.' },
    ],
  },
  {
    id: '2026-11-06b', fecha: '6 de noviembre de 2026', titulo: 'Estrellas moradas y Polvo Estelar',
    cambios: [
      { tipo: 'nuevo', texto: '🟣 Estrellas moradas: un campeón con 5★ puede seguir ascendiendo hasta 5 estrellas moradas. Cuestan 10/15/20/25/30 copias y 300/500/750/1,000/1,500 de Polvo Estelar. Cada una da +5% de Vida, Daño y Velocidad (hasta +40% en total con las normales).' },
      { tipo: 'nuevo', texto: '✨ Polvo Estelar (antes «otros fragmentos»: lo que ya tenías se conserva). Se gana en los cofres del Jefe de Raid, en las oleadas de jefe de la Horda y al terminar la temporada de la Arena.' },
      { tipo: 'cambio', texto: '⭐ Las estrellas ahora solo suben Vida, Daño y Velocidad; ya no dan puntos de crítico, puntería, resistencia, etc.' },
      { tipo: 'cambio', texto: '🧩 Desfragmentar da solo fragmentos de Runa (1 o 2 por copia). «Desfragmentar todas» se cambió por «Seleccionar para desfragmentar»: eliges qué campeones y cuántas copias.' },
    ],
  },
  {
    id: '2026-11-06', fecha: '6 de noviembre de 2026', titulo: 'Veneno, Congelación y Jefe de Raid',
    cambios: [
      { tipo: 'cambio', texto: '🧪 Veneno escalonado: las acumulaciones ya no se suman. El daño es el Veneno más alto ×1.5 por cada acumulación extra (3 Venenos = ×2.25). Tope de 10 acumulaciones; con Orochimaru, 12.' },
      { tipo: 'cambio', texto: '❄️ Congelación contra inmunes al Control: ahora les entra sin hielo. Nunca pierden el turno, pero sí bajan su Velocidad (−25%, o −50% con Mega). Quien es inmune a la Congelación en concreto la sigue bloqueando.' },
      { tipo: 'cambio', texto: '👑 Jefe de Raid: su Resistencia sube con la dificultad: Fácil 50%, Normal 75%, Difícil 100%, Brutal 125%, Pesadilla 150%. Sube tu Puntería para que tus debuffs entren siempre.' },
      { tipo: 'cambio', texto: '🐒 Wukong: revive al final de la ronda siguiente a la que murió, con todo su HP, y sin límite de veces.' },
      { tipo: 'cambio', texto: '🐍 Loki: Glorioso Propósito ahora da Espejismo a todos sus aliados (devuelven el 30% de cada golpe).' },
      { tipo: 'cambio', texto: '🐍 Orochimaru: Muda de Piel cura 5% de su HP máx. cada vez que un Veneno hace daño, sin límite por ronda.' },
      { tipo: 'mejora', texto: '🧰 Los cofres del Jefe de Raid tienen nombre (Madera, Plata, Oro y Arcano) y los de Madera y Plata ya tienen su imagen.' },
      { tipo: 'mejora', texto: '🔥 Madara estrena ilustración, y los Uchiha ahora se llaman solo por su nombre: Madara, Itachi, Obito y Sasuke.' },
      { tipo: 'mejora', texto: '💬 Las confirmaciones y avisos ahora aparecen en una ventana del juego, no del navegador.' },
      { tipo: 'mejora', texto: '📱 Celular: al armar tu equipo ya se ven los 5 lugares y el botón 🎲; en batalla vertical la barra de turnos ya no queda tapada; el Jefe de Raid ya no se sale de la pantalla (dificultades, barra de HP y reloj visibles); las tablas de la Arena y del Raid se deslizan de lado, y el botón de Venganza siempre está a la vista.' },
    ],
  },
  {
    id: '2026-11-05', fecha: '5 de noviembre de 2026', titulo: 'Superman y Satoru Gojō',
    cambios: [
      { tipo: 'nuevo', texto: '🦸 Superman (Daño · Tanque) llega al sobre Unbreakable Force: protege a sus aliados de los críticos y guarda Energía Solar para su Superflare.' },
      { tipo: 'nuevo', texto: '🕶️ Satoru Gojō (Control · Daño) llega al sobre Unbreakable Force: su Expansión de Dominio aturde al equipo enemigo varias rondas.' },
      { tipo: 'mejora', texto: '🔎 Colección: nuevo filtro por buffs y debuffs.' },
    ],
  },
];
