# Overstrike 2 — Registro de mecánicas

Referencia oficial de **todas** las piezas del juego. Cada mecánica existe **una sola vez** en el motor
(`prototipo/js/motor/`) y los personajes solo la combinan desde su ficha. Si una ficha necesita algo que no
está aquí, primero se define y se agrega a este registro; nunca se programa "solo para ese personaje".

---

## 1. Estadísticas

| Estadística | Base común (todos) | Notas |
|---|---|---|
| HP, Daño, Velocidad | De la ficha | HP 500–800 · Daño 40–90 · Velocidad 60–100 · regla **1 Daño ≈ 10 HP** |
| Prob. Crítico | 5% | |
| Daño Crítico | 50% | Crítico = daño × (1 + Daño Crítico) |
| Puntería | 50% | Para aplicar debuffs a enemigos, contra su Resistencia (ver **Tirada de Puntería**). Los buffs no la usan. Puede quedar negativa (Ceguera) |
| Resistencia | 50% | Defiende de los debuffs contra la Puntería del rival |
| Armadura | 0% | Reduce el daño recibido · **tope 75%** |
| Bloqueo | 0% | Anula el movimiento completo (daño y efectos) · **tope 50%** |
| Daño DoT | 0% | Aumenta los DoT que aplica |
| Penetración de escudo | 0% | % del daño que ignora el Escudo (tope 100%) |

- Estadística final = (base + suma de planos) × (1 + suma de %).
- La ficha indica solo lo que se **suma** a la base común.

**Rangos por rol (estadísticas base, obligatorios):** Tanque 750–850 HP / 40–55 Daño · Luchador 650–750 / 60–75 ·
Asesino 500–600 / 75–90 · DoTer 550–650 / 45–60 · Soporte 550–650 / 40–55 · Control 600–700 / 50–65 ·
Invocador 500–700 / 55–70. **Velocidad por rol (2026-10-29):** Tanque 80–95 · Soporte 85–100 · DoTer 85–105 ·
Invocador 85–105 · Control 90–110 · Luchador 95–120 · Asesino 105–130. Rol "Daño": según su lore, perfil Luchador o Asesino
(en el juego sigue diciendo "Daño"). Manda el **rol primario**; el lore solo decide el lugar **dentro** del rango (p. ej. un
tanque muy rápido en su historia será de los tanques más rápidos, pero nunca más que un Luchador veloz). Las estadísticas
son coherentes con el roster y **no se suben para ganar más**: la tasa de victoria se ajusta con los **movimientos**
(multiplicadores, cooldowns, efectos, pasiva). Las transformaciones conservan su diferencia con la forma base.

**Balance de la beta (2026-10-21):** todos los campeones oficiales quedaron entre ~46% y ~53% de victorias contra
equipos al azar (simulación de 12,000 partidas 5 vs 5 entre todo el roster). En partidas al azar el promedio de todo el
roster es siempre 50%; lo que decide es la estrategia, la sinergia y el equipamiento.

## 2. Movimientos

Cada personaje tiene exactamente **3 movimientos**, una **pasiva** y, opcionalmente, una **habilidad de líder**.

| Categoría | Cooldown | Empieza | Multiplicador sugerido |
|---|---|---|---|
| Básico | 0 | Listo | 80–110% |
| Especial | 2–3 | Listo | 130–180% (1 objetivo) · 60–90% (AOE) |
| Over | 4–5 | En espera: disponible desde la ronda 3 | 220–300% (1 objetivo) · 120–150% (AOE) |

- El cooldown baja 1 al **final de cada ronda** y se reinicia al usar el movimiento.
- **Escalado del daño:** primero se calcula el Daño base y luego se aplica el % del movimiento.
  - **Daño:** Daño.
  - **HP:** HP máx. ÷ 15.
  - **Velocidad:** Velocidad × 0.75.

  - **HP máx.** (solo curas/escudos "X% del HP máx."): HP máx.

  El mixto o repartido entre movimientos es lo normal para personajes que no son de Daño. Curas y escudos pueden usar las mismas fuentes.

**Objetivos:** `enemigo` · `aliado` · `todosEnemigos` · `todosAliados` · `propio`.
**Estilo visual:** `melee` (se lanza hacia el objetivo) · `ranged` (proyectil) · `support`.

## 3. Turnos y rondas

- **Turno extra:** se juega de inmediato, después del movimiento que lo dio y de sus invocaciones. No procesa efectos de inicio de turno (DoT, Regeneración, Control) ni baja cooldowns. No hay límite de turnos extra (habrá mecánicas que reaccionen a ellos, p. ej. Anticipación).

- **Orden:** cada personaje vivo actúa una vez por ronda, por Velocidad actual. El orden se recalcula después de cada acción.
- **Empates:** gana la Velocidad base; si persiste, se decide al azar.
- **DoT de turno** (Quemadura, Veneno): hacen daño al **inicio del turno** del afectado.
- **Final de la ronda:** bajan duraciones, contadores de Bomba y cooldowns.
- **Límite de 20 rondas** (`LIMITE_RONDAS` en `reglas.js`): al terminar la ronda 20, gana el equipo con **más personajes vivos** (las invocaciones no cuentan). Mismo número = **Empate**. Evita partidas infinitas (p. ej. Shaka contra Shaka); en simulaciones 5 contra 5 llega al límite ~1% de las partidas.
- **Regla general de duraciones:** si un efecto se aplica a alguien que **ya actuó** en la ronda (o que está actuando), su duración no baja al final de esa ronda. Así **"N rondas" = N turnos del afectado**. Por ejemplo, una Quemadura de 1 ronda siempre hace daño 1 vez.

## 4. Resolución de un golpe

1. **Bloqueo** (una tirada por objetivo y movimiento): si bloquea, no hay daño ni efectos.
2. Daño base × % del movimiento × (1 + bonos acumulados del movimiento).
3. **Crítico:** × (1 + Daño Crítico).
4. **Miedo** del atacante: × 0.75.
5. **Congelación** del objetivo: × 1.30, y se rompe el hielo.
6. **Armadura:** × (1 − Armadura).
7. **Reducciones** por categoría (p. ej. líder).
8. **Penetración de escudo:** esa parte va directo al HP; el resto golpea el Escudo, y lo que sobra del Escudo pasa al HP.
9. **Después del golpe:** se activa "al acertar crítico" y luego Sangrado/Hemorragia del objetivo.
10. **Efectos del movimiento:** se aplican si no fue bloqueado.

## 5. Categorías de daño

| Categoría | Ejemplos | Armadura / Escudo | ¿Se bloquea? | ¿Crítico? | ¿Cuenta como golpe? |
|---|---|---|---|---|---|
| **Golpe** | Movimientos de ataque, invocaciones | Sí | Sí | Sí | Sí |
| **DoT** | Quemadura, Veneno, Sangrado, Hemorragia, Bomba | No | No | No | No |
| **Efecto** | Tsukuyomi, Katon, daño adicional | Sí | No | No | No |
| **Robar HP** | Susanoo | No | No | No | No — y no le afectan las reducciones |

- El daño **por efecto** se calcula sobre el daño **final**.
- Las piezas de **reducción de daño** filtran por categoría (golpe / dot / efecto).

## 6. Buffs y debuffs

Solo existen **buffs** y **debuffs**. Cada uno lleva **etiquetas** internas para filtros.

- **Aplicación:**
  - Debuff a enemigo, en 2 filtros (estilo Raid):
    1. **Probabilidad del movimiento** (`prob` en la acción de la ficha; **100% si la ficha no la indica**). Si falla, no pasa nada (no se muestra "Resistido"). Guía para fichas: Básicos 10–30%, Especiales 30–60%, Overs 60–100%; cuanto más potente el debuff, más baja.
    2. **Tirada de Puntería**. Si la Puntería del atacante **≥** la Resistencia del objetivo, **entra siempre**. Si no, la probabilidad es `100% − (Resistencia − Puntería)`, con un **mínimo de 10%** (nadie es inmune solo por estadísticas). Si falla: "Resistido". Ej.: base contra base (50% vs 50%) = entra siempre (decide solo el % del movimiento); contra Protección (50% vs 80%) = 70%; con Ceguera contra base (0% vs 50%) = 50%.
  - `probSiMasRapido`: probabilidad distinta contra objetivos **más rápidos** que quien lo aplica (p. ej. Deep Freeze: 75%, o 100% contra los más rápidos que Sub-Zero).
  - **Cada golpe tira por separado:** en ataques a varios, una tirada por objetivo; en multi-golpe al mismo objetivo, una tirada por golpe (2 golpes = 2 tiradas).
  - Las copias de **Propagar** solo hacen el filtro 2.
  - `irresistibleSi: <efecto>`: si el objetivo tiene ese efecto, se salta el filtro 2 (no se puede resistir). P. ej. el Miedo de Loki contra envenenados.
  - **Buffs a aliados (incluido uno mismo): siempre se aplican (100%).**
- **Siempre se aplican (100%):** curaciones directas, **escudos**, limpiezas y buffs.
  - Escudo y Curación son conceptos **separados**, con etiquetas distintas.
  - Los **escudos no tienen duración ni tope**: se acumulan y duran hasta que los rompen.
- **Limpiar** (debuffs de aliados): nunca falla.
- **Disipar** (buffs de enemigos): una **Tirada de Puntería** **por cada buff**.
- Si se quitan menos de los que hay, se eligen **al azar**.

### DoT (etiqueta `DoT`)

| Debuff | Etiquetas | Cuándo hace daño | Regla |
|---|---|---|---|
| 🔥 Quemadura | DoT, Fuego | Inicio del turno | % HP máx. × (1 + Daño DoT). Una nueva deja la más fuerte + 10% de la más débil y reinicia la duración. Sin tope |
| 🧪 Veneno | DoT, Veneno | Inicio del turno | **Escalonado**: cada Veneno vale 2% + 5% del Daño DoT de quien lo aplicó; las acumulaciones **no se suman**: el daño es el Veneno más alto × **1.5^(acumulaciones − 1)** (`DOT.multVeneno`). Hasta **10** acumulaciones (pasiva `venenoMax` las sube, p. ej. Orochimaru); al tope, un Veneno nuevo refresca el más débil. `activarDoT` usa el mismo cálculo |
| 🩸 Sangrado | DoT, Sangrado | Cada golpe recibido | 3% + 10% Daño DoT. No se acumula (se queda el más alto). Sin duración. Si ya sangraba y recibe otro: 30% de convertirse en Hemorragia |
| 🩸 Hemorragia | DoT, Sangrado | Cada golpe recibido **y** cada movimiento propio | Crece +1 punto por golpe recibido. Sin duración. Un Sangrado nuevo no le hace nada |
| 💣 Bomba | DoT, Explosivo | Al llegar a 0 su contador | Máx. 2 (jefes: 5). En un mismo movimiento, a cada portador solo le pueden estallar tantas Bombas como su máximo (por `detonar`, pasivas al golpear o al morir); la cuenta regresiva no tiene ese límite. Salpica 25% a los aliados del objetivo. Si el portador muere, explota solo la salpicadura. Limpiar la desactiva |

### Control (etiqueta `Control`)

| Debuff | Efecto | Mega |
|---|---|---|
| 💫 Aturdimiento | Pierde su próximo turno | 2 turnos |
| ❄️ Congelación | Dura 2 rondas y da −25% Velocidad todo ese tiempo. Crea **1 capa** de hielo: si llega a su turno con capas, pierde el turno (y el hielo desaparece, el debuff sigue). Cada **golpe** rompe 1 capa con +8% de daño; DoT, daño por efecto y golpes bloqueados no rompen capas, ni los golpes de un movimiento que aplica Congelación | Congelar a alguien congelado (tirada normal) = Mega: **2 capas**, −50% Velocidad, renueva 2 rondas. Congelar una Mega no hace nada. **Contra inmunidad al Control** (pasiva con `'Control'` o la protección contra el bloqueo infinito) entra **sin hielo**: 0 capas, nunca pierde el turno, no hay +daño por romper; solo baja la Velocidad (Mega también, −50%). La inmunidad **específica** a Congelación (`inmuneA: ['freeze']`, Escudo Hyliano, Lich King) o a todos los debuffs la sigue bloqueando |
| 🔇 Silencio | Bloquea al azar uno de sus movimientos que **no esté en cooldown** (dura rondas; al transformarse sigue bloqueada esa categoría). Si no tiene ningún movimiento usable, pierde el turno (con inmunidad anti-cadena). La Posesión gana: el poseído usa su Básico igual | — |
| 👁️ Posesión | En su turno ataca a un aliado suyo al azar con su Básico | 2 turnos |
| 🌀 Confusión | 50% de que un movimiento de un objetivo vaya a un personaje al azar (dura rondas) | — |
| 😱 Miedo | No puede usar su **Especial** ni su **Over**, tampoco mediante pasivas o reacciones, y hace −25% de daño (dura rondas). Ya no cambia el orden de turnos. Con el Básico silenciado pierde el turno (como con Silencio) | — |
| 🗣️ Incitar | Solo puede usar su **Básico** y solo contra **quien lo incitó**, aunque tenga Sigilo o haya Provocación (dura rondas). Si quien lo incitó muere, vuelve a actuar normal. Si su Básico está silenciado, pierde el turno. No quita turnos (no activa la regla anti-bloqueo) | — |

- "Próximo turno" es literal: si aún no había actuado en la ronda, pierde ese mismo turno.
- No acumulan turnos: se queda el mayor.
- **Protección contra el bloqueo infinito:** al terminar de perder turnos por Aturdimiento, Congelación, Posesión o Silencio, el personaje queda inmune a esos cuatro durante su siguiente turno.

### Buffs

| Buff | Etiquetas | Efecto |
|---|---|---|
| ⚔️ Furia | Estadística | **+50% Daño** fijo (dura rondas). Valor universal en `reglas.js → BUFFS` |
| 🔰 Protección | Estadística | **+30% Resistencia** (dura rondas) |
| 💚 Regeneración | Curación | Cura **10% del HP máx.** del portador al inicio de su turno (dura rondas) |
| 👤 Sigilo | Sigilo | Los enemigos no pueden elegirlo con ataques de **un objetivo** (sí lo alcanzan AOE, golpes al azar e invocaciones). Si todos sus aliados lo tienen, no cuenta. Se rompe al recibir **cualquier** daño que baje HP o Escudo. No se puede aplicar a quien tiene Provocación, y recibir Provocación lo quita |
| 🗡️ Perforación | Estadística | **+50 puntos de Penetración de escudo** (0% → 50%; tope 100%) |
| 💢 Frenesí | Estadística | **+50% Prob. Crítico** (puntos: 5% → 55%) |
| ⚡ Celeridad | Estadística | **+20% Velocidad** |
| 🪓 Letalidad | Estadística | **+30% Daño Crítico** (puntos: 50% → 80%) |
| 🏹 Agudeza | Estadística | **+50% Puntería** (puntos: 50% → 100%; para superar Resistencias altas) |

### Debuffs de estadística

| Debuff | Etiquetas | Efecto |
|---|---|---|
| 🕶️ Ceguera | Estadística | **−50 puntos de Puntería** (50% → 0%; contra Resistencia base, entra la mitad de las veces). La Puntería puede quedar negativa. Solo afecta la aplicación de debuffs y Disipar (los golpes no fallan; para eso existe Bloqueo) |
| 💥 Desgaste | Estadística | −5 puntos de Armadura al aplicarse y −5 más por cada golpe recibido (no bloqueado), hasta −25. Sin duración: dura hasta que lo limpien. Reaplicarlo no suma. La Armadura nunca baja de 0% |
| 🦠 Peste | Peste | No puede recibir **ninguna** curación (incluye robo de vida, Robar HP, Regeneración y pasivas). Sí recibe escudos. Peste sobre Peste = Peste Negra |
| ☠️ Peste Negra | Peste | Igual que Peste y además, al final de cada turno del portador (también si lo perdió), pierde **5% del HP máx. original** (piso: 25%). No es daño: el HP actual solo baja si queda por encima del nuevo máximo. La pérdida es **permanente** aunque se limpie (solo la recuperan futuras mecánicas de aumento de HP máx.) |
| 🔆 Quemadura Solar | Quemadura Solar | Toda curación que reciba (movimientos, Regeneración, robo de vida, Robar HP, pasivas) se vuelve **daño por el monto completo**, aunque tenga el HP lleno. Ignora Armadura y Escudo, no se bloquea ni es crítico, le afectan las reducciones de DoT, rompe Sigilo y nadie recibe crédito si mata. Gana a la Peste. **No** cuenta como Quemadura. Las pasivas "solo si cura" no se activan sobre él y la IA no lo cura con curaciones de un objetivo. Se puede limpiar |
| 🥱 Agotar | Estadística | **−15% de Daño** (dura rondas). Valor en `reglas.js → DEBUFFS.agotar`. P. ej. Revival Jam de Marik |
| 💔 Debilitar | Estadística | Recibe **+50% de daño** de golpes y daño por efecto, calculado **después** de la Armadura (no afecta DoT ni Robar HP) |
| 🎯 Expuesto | Estadística | Recibe **+25% de daño** de golpes y daño por efecto, después de la Armadura (como Debilitar, pero menor; se suman si tiene los dos). Se aplica con `irresistible` cuando es sobre sí mismo |
| 🪞 Reflejar | Reflejo | Cada **golpe** que recibe de un enemigo le devuelve al atacante el **30%** del daño recibido (HP + Escudo), como **daño por efecto que ignora Armadura** (sí le afectan el Escudo y las reducciones de daño): no es golpe (no rebota entre dos Reflejars ni activa Sangrado/contraataques), no es crítico ni se bloquea. El portador recibe el golpe completo. No refleja DoT ni daño por efecto. Se puede Disipar |
| 🧊 Aura Gélida | Hielo | El portador recibe **−20%** de daño de los **golpes** enemigos y, cuando lo golpean, tiene **50%** de probabilidad de aplicarle Congelación al atacante (con Tirada de Puntería del portador). Siempre dura 2 rondas. **Se puede disipar** |
| 📍 Aguja Escarlata | Aguja | (debuff, contador hasta 14) Cada aguja le quita **0.5%** del HP máx. al inicio de su turno y le hace recibir **+3%** de daño de Veneno, Sangrado y Hemorragia. Se clavan sin tirada (acción `clavarAgujas { n }`). Se puede limpiar. Un movimiento con `consumeAgujas { pct }` hace +pct por aguja del objetivo y las consume (Antares de Milo); la IA lo apunta al enemigo con más agujas |
| 🚫 Bloquear Buffs | Bloqueo | (debuff) No puede recibir buffs **nuevos** mientras dure. No afecta a los que ya tiene, a los permanentes ni a las cargas |
| ♨️ Aura de Fuego | Fuego | Cuando el portador recibe un **golpe** de un enemigo, tiene **50%** de probabilidad de aplicarle al atacante Quemadura 5% (1 turno), con Tirada de Puntería del portador |
| 🦠 Infectar | Veneno | Cuando el portador recibe un **golpe** de un enemigo, el atacante recibe **Veneno sin tirada** (siempre entra, salvo inmunidad). Puede venir como buff permanente de una pasiva (`efectosPermanentes: ['infect']`, p. ej. Muzan) o con duración |
| 🎯 Provocación | Provocación | Los enemigos deben dirigirle sus movimientos de **un objetivo** (incluidas invocaciones). No afecta AOE, objetivos al azar, movimientos a aliados, Confusión ni Posesión. Con varios, se elige entre ellos. Se puede Disipar |
| ✦ Invocación | Invocación | Ver sección 9 |

## 7. Acciones universales (lo que un movimiento o pasiva puede hacer)

| Acción | Parámetros | Descripción |
|---|---|---|
| `efecto` | id, valor, dur, mega, veces | Aplica un buff/debuff del registro (con su tirada) |
| `curar` | pct, escala · o `base: 'hpMaxObjetivo'` · o `base: 'curacion'` | Curación directa (siempre se aplica). Puede ser % del HP máx. del objetivo o % de la curación que activó una pasiva |
| `bonoPermanente` | stat, pct, por | Bono permanente (p. ej. `hpPct` × Quemaduras en enemigos). Si sube el HP máx., el actual sube lo mismo |
| `activarDoT` | efecto | Hace el daño de un DoT al instante sin consumirlo ni quitarle duración (cuenta como daño DoT). Con Veneno suma **todas** las acumulaciones |
| `extenderDuracion` | efecto, rondas | Suma rondas a un DoT activo |
| `transformar` | turnos | Transforma al personaje en su forma (ver sección 12) |
| `escudo` | pct, escala, dur | Da el buff **Escudo** de pct × HP máx. de quien lo pone (o la `escala` indicada) durante `dur` rondas (1 por defecto). Ver sección 29 |
| `limpiar` | cantidad, etiqueta | Quita debuffs |
| `disipar` | cantidad, etiqueta | Quita buffs (tirada por buff) |
| `bonoPermanente` con `tope` | stat, pct, tope | Igual, pero sin pasar de `tope` acumulado (p. ej. Doom: +10% HP máx., hasta +50%) |
| `invocar` | key, prob | Invoca esa invocación concreta (con `prob` opcional). P. ej. Clon de Sombra de Naruto |
| `robarHpMax` | pct | Le quita pct de HP máx. al objetivo para el resto de la partida y quien lo usa gana esos puntos como HP máx. permanente y se cura lo mismo. A jefes no se les baja el HP máx.: reciben ese daño (pct de su HP de referencia) y se gana lo mismo. P. ej. Camino Preta de Pain (5%) |
| `reducirHpMax` | pct, tope | Baja el HP máx. del objetivo para el resto de la partida (acumulable hasta `tope`); su HP actual no puede quedar por encima. P. ej. Fusión con Kurama: 5% por golpe, hasta −30% |
| `hemorragia` | — | Convierte el Sangrado del objetivo en Hemorragia (garantizado, sin tirada; conserva su %) |
| `golpeDirecto` | pct, nombre | Un golpe más (mismo cálculo que un golpe normal) a cada destino. Destino `a: { enemigosCon: [efectos] }` = enemigos con alguno de esos efectos, sin el objetivo principal (p. ej. Lanza de Draupnir) |
| `ganarCargas` | efecto, max, cantidad | Gana cargas de ese tipo (p. ej. Espada del Poder: 1 de Poder de Grayskull) |
| `robarHP` | pct | Roba % del HP máx. y cura al ladrón |
| `danoEfecto` | fraccion | Daño por efecto = fracción del daño que activó la acción |
| `replicarDoT` | efecto, factor | Daño por efecto igual a factor × el DoT del objetivo, sobre el HP máx. de cada destino |
| `detonar` | — | Explota ya las Bombas del objetivo (las que pasen del cupo de estallidos del movimiento se quedan puestas) |
| `usarMovimiento` + `despues: true` | categoria | Igual, pero **espera** a que termine el movimiento en curso; si su destino cayó, va a otro enemigo al azar. Destino `a: { distintos: N }` = N enemigos al azar distintos. P. ej. Anillo de Hielo: 2 Descargas de Escarcha |
| `usarMovimiento` | categoria | Usa uno de sus propios movimientos sobre el destino, igual que el normal (puede aplicar efectos, activa Hemorragia, etc.), pero **no** gasta su turno ni cambia su cooldown. P. ej. Absolute Zero de Sub-Zero: Ice Blast a un enemigo al azar |
| `propagar` | efecto | Copia un debuff del objetivo principal **en su estado actual** (intensidad, duración restante, acumulación, turnos, capas, reducción de Desgaste…) a los destinos. Cada copia hace su Tirada de Puntería y se apila con las reglas normales. Funciona aunque el objetivo muera. **Restricción:** si la ficha indica un debuff (`efecto: 'burn'`, como Purgatorio de Rengoku), solo propaga ese y, si el objetivo no lo tiene, no pasa nada. Sin restricción (`efecto: 'azar'`, como Bola de Fuerza de Reptile), elige uno al azar entre **cualquier** debuff que el objetivo **ya tenía antes** del movimiento. El Silencio copiado bloquea un movimiento al azar del nuevo objetivo |
| `efecto` con `idAzar: [ids]` | sinRepetir | Elige al azar uno de los efectos (por cada objetivo). Con `sinRepetir` no elige uno que el objetivo ya tenga activo |
| `extenderInvocaciones` | turnos | +N turnos de duración a todas las invocaciones activas del objetivo |
| `reducirCooldown` | cantidad, categorias | Baja el cooldown de esos movimientos del objetivo (p. ej. Viserion: Especial y Over de Daenerys) |
| `turnoExtra` | — | El objetivo gana 1 turno extra (ver sección 3) |
| `bonoPermanente` con otra `stat` | stat, pct | P. ej. `critDmg` +5% por cada crítico (Teletransportación). Sin tope, se conserva entre formas |
| `multiple` | acciones | Aplica varias acciones a **los mismos** objetivos elegidos (p. ej. Escudo + Furia a 3 aliados al azar) |
| `curar` + `porCada: 'eliminados'` | pct, escala | Cura una vez por cada enemigo eliminado por ese movimiento (p. ej. Explosión Divina: 20% del HP máx. de Thor por cada uno) |
| `disipar` + `sinTirada: true` | cantidad | Quita los buffs sin tirada de Puntería (sin `cantidad` = todos). P. ej. Poder de Grayskull |
| `transferirBuffs` | — | Quita **todos** los buffs disipables del objetivo (no invocaciones, no permanentes) y se los da al aliado del ejecutor en la **misma posición** (o a uno al azar si cayó). Sin tirada. P. ej. Voluntad de Hierro de Doom |
| `activarCooldown` | categoria, prob | Pone ese movimiento del objetivo en su cooldown **completo** (si era menor). Sin tirada de Puntería; `prob` opcional. P. ej. Voluntad de Hierro: 60% al Over |
| `robarBuffs` | cantidad | Quita buffs al azar al objetivo y se los pasa al ejecutor (no roba invocaciones ni lo no disipable). P. ej. Truco de la Serpiente de Loki |
| `danoPorDebuffs` | efectos, pct | Daño por efecto = pct × HP máx. del objetivo **por cada** efecto de la lista que tenía **antes** del movimiento (Mega Congelación cuenta como Congelación). **Ignora Armadura**; el Escudo sí absorbe. P. ej. Apocalipsis de Lich King: 10% por Congelación y 10% por Posesión (máx. 20%) |
| `danoSegunEnemigos` | efecto, pct | Daño por efecto al objetivo = suma de pct × HP máx. de **cada enemigo** con ese efecto (p. ej. Spear: 2% por cada enemigo quemado) |
| `danoRepartido` | base `'escudosEquipo'`, pct, paquetes | Total = pct × suma de los Escudos de todo el equipo del ejecutor (incluido él; no los consume). Se divide en N paquetes (10 por defecto) que caen al azar sobre enemigos → reparto desigual. Es daño por **efecto** (aplica Armadura y Escudo, sin bloqueo ni crítico) |

**Modificadores de un golpe (en la ficha del movimiento):**
- `critExtra`: suma puntos de Prob. Crítico solo a ese ataque.
- `bonoPorDebuffs { pct }`: +pct de daño contra cada objetivo por cada **tipo distinto** de debuff que tenga (3 Venenos cuentan como 1; sin tope). P. ej. Explosión Divina de Thor: +30%.
- `consumeCargas { pct, efecto }`: al usarlo consume **todas** las cargas de ese tipo (`efecto`: 'cargas' = Furia Dorada por defecto, 'orgullo' = Orgullo Sayajin); cada una suma +pct de daño a ese movimiento (p. ej. Gran Cuerno: +15% por carga; Final Flash: +15% por Orgullo). Condición para sus efectos: `cargasConsumidasMin: N`.
- **Según el equipo equipado** (`conEquipo { equipo: { tipo | categoria, min }, cambios }`): si el personaje lleva esas reliquias (cuenta los espacios **no bloqueados** por **tipo** — Espada, Arco, Lanza, Yelmo, Pechera, Botas, Anillo, Amuleto — o por **categoría** — Arma, Equipación, Accesorio), el movimiento cambia al empezar la partida (el equipo no cambia en batalla). P. ej. Espadas del Caos de Kratos: con 2 Espadas, 2 golpes de 60%. Mientras no exista el inventario de reliquias, cuenta el equipo de la ficha.
- `bonoContra { efecto | [efectos], pct }` (en un **movimiento**): +pct de daño de ese movimiento contra objetivos con ese efecto (p. ej. Kirin de Sasuke: +50% contra quemados).
- `bonoSiObjetivoMasHp`: +pct de daño si el objetivo tiene más HP actual que el atacante (p. ej. Asesino de Dioses de Kratos: +30%).
- `bonoPorEscudoPropio`: suma al golpe ese % del Escudo actual del atacante (no lo gasta; puede ser crítico). P. ej. Fervor Místico de Doom: 30%.
- `sinCritico`: ese ataque no puede ser crítico.
- `sobrante`: si el golpe mata al objetivo, el daño que sobró (ya mitigado) pasa a otro enemigo al azar como daño por efecto (una sola vez). P. ej. Bastón Prodigioso de Wukong.
- **Efectos `cuando: 'antes'`:** se aplican a cada objetivo **antes** de golpear (p. ej. Ahora Nos Ves: robar todos los buffs y después atacar).
- **Quemadura inextinguible** (`inextinguible: true` en la acción de Quemadura): **no se puede limpiar** (solo termina por duración). Si se fusiona con otra Quemadura, la fusionada queda inextinguible. Se muestra como ⚫🔥 Amaterasu. P. ej. Amaterasu de Sasuke.
- **Acción `efecto` con `finDeRonda: true`** (y `dur: 1`): el efecto expira al final de la ronda en curso aunque el objetivo ya haya actuado (excepción a la regla general de duraciones). P. ej. Kamui de Obito: Sigilo hasta el final de la ronda en que lo golpearon.
- **Acción `efecto`:** `probSiPropioTiene { efecto, factor }` (multiplica la probabilidad si quien lo aplica tiene ese efecto; p. ej. Loki con Desgaste: ×0.5), `probSiConBuff` (otra probabilidad si el objetivo tiene algún buff, sin contar invocaciones) e `irresistible: true` (siempre entra: sin tirada de Puntería vs Resistencia).
- `golpeExtraContra { efecto, prob }`: prob de **un** golpe más (mismo %) a **otro** enemigo que tenga ese efecto (nunca al mismo objetivo; si no hay otro, nada). Ese golpe no provoca otro. P. ej. Descarga de Escarcha de Jaina: 20% contra otro congelado.
- `golpeExtraSiCritico`: si algún golpe fue crítico, **un** golpe más (máximo uno) al mismo objetivo; si murió, a un enemigo al azar (p. ej. Venganza Eterna de Scorpion).
- `critExtraSi { teniaAntes, pct }`: +pct de Prob. Crítico contra los objetivos que **ya tenían** ese efecto **antes** del movimiento (p. ej. Deep Freeze: +50% contra los ya congelados).
- `criticoSiHpMin`: crítico garantizado si el objetivo tiene ese % de HP o más (se puede **bloquear**).
- `ignoraArmadura`: resta **puntos** de Armadura al objetivo (0.10 = 40% → 30%; 1 = la ignora toda).
- Condición `objetivoEfectoDurMin { efecto, dur }`: el objetivo tiene ese efecto con `dur` rondas o más (p. ej. Llamarada de Meleys: aturde si la Quemadura dura 4+).
- `ignoraArmaduraSi { efecto, puntos }`: igual, pero solo contra objetivos que tienen ese efecto en el momento del golpe (p. ej. Ice Blast: 25 puntos contra congelados).
- `bonoPorDuracionDebuffs { pct, max }`: +pct de daño por cada ronda restante de los debuffs del atacante y del objetivo; cada Veneno cuenta por separado y los debuffs sin duración no suman (p. ej. Truco de la Serpiente de Loki: +10%, máx. +100%).
- `bonoPorAcumulacion { efecto, pct, max }`: +pct de daño por cada acumulación de ese efecto en el objetivo, hasta `max` acumulaciones (p. ej. Fatality de Reptile).
- `bonoPorHpPerdido { cada, pct }`: +pct de daño por cada tramo completo de HP perdido del atacante.
- `objetivo: 'azar'` + `golpes: N`: cada golpe va a un enemigo al azar (puede repetir; ignora Provocación; si el elegido ya cayó, va a otro vivo).

**A quién (`a`):** `objetivo` · `propio` · `todosEnemigos` · `otrosEnemigos` · `todosAliados` · `aliadoMasHerido` · `sobrevivientes` · `{ azar: N }` (N enemigos al azar, pueden repetir) · `{ distintos: N }` (hasta N enemigos distintos) · `otroEnemigoAzar` (un enemigo al azar distinto del objetivo principal) · `{ azarCon: { efecto, min } }` (un enemigo al azar con al menos `min` acumulaciones de ese efecto; respeta Esquiva Área en movimientos de área) · `{ aliadosAzar: N }` (N aliados al azar; puede incluir al ejecutor y repetir).

## 8. Gatillos y condiciones

- **Cuándo se ejecuta un efecto del movimiento:**
  - `objetivo`: por cada objetivo, si no fue bloqueado (por defecto).
  - `critico`: cada vez que un golpe es crítico; en AOE puede activarse varias veces.
  - `final`: una vez al terminar el movimiento.
- **Gatillos de pasiva:**
  - `alAcertarCritico`.
  - `alDanoDoT`: cada vez que un DoT hace daño. Se puede filtrar por `tipo` y por lado (`en: 'enemigos'`, o `en: 'propio'` = solo cuando el DoT lo daña a él mismo, p. ej. Shinobu se cura con su propio Veneno).
  - `alCurarAliado`: cada vez que un aliado **que no sea el dueño de la pasiva** recibe una curación real (incluye robo de HP).
  - `alEliminar`: cuando el personaje **o sus invocaciones** eliminan a un enemigo (no cuentan muertes por DoT).
  - `alIniciarTurno`: al empezar su turno, **solo si de verdad actúa** (no si pierde el turno por Control o Silencio; tampoco en turnos extra). Va después del DoT de inicio de turno.
  - `alGolpear`: cada vez que el dueño golpea (no bloqueado). Filtro opcional `objetivoTiene: <efecto>` (p. ej. Reptile: Sigilo al golpear a un envenenado).
  - `alTransformarse`: al transformarse. Usa la pasiva que tenía **antes** de transformarse (p. ej. Sangre Sayajin al pasar a Super Sayajin 3).
  - `alPerderEscudo`: cada vez que el dueño o un aliado pierde Escudo por un golpe o daño por efecto (los DoT no tocan escudos). `objetivo` = quien lo perdió.
  - `alSerAtacado`: una vez por cada **movimiento** enemigo que lo tuvo de objetivo (incluye área). Filtro `atacanteTiene: <efecto>` (el atacante ya lo tenía **al empezar** su movimiento; no cuenta si lo recibe durante el ataque, p. ej. por Aura de Fuego). Con `usarMovimiento` + `contraataque: true` es un **contraataque**: va después del movimiento enemigo, **un contraataque no provoca otro**, y no contraataca si tiene un Control que le quita turnos. Destino `a: 'atacante'`.
  - **Al terminar un efecto:** un buff/debuff puede llevar `alTerminar: <acción>`: cuando **expira por duración** (no si lo disipan o limpian), quien lo aplicó ejecuta esa acción. Destino `a: 'ultimoAtacante'` = el último enemigo que le hizo daño (o uno al azar). Una Provocación puede llevar `cargasX: N` (mientras dure, cada golpe da N cargas). P. ej. Orgullo del Toro Dorado: al terminar su Provocación, Aldebarán lanza Gran Cuerno.
  - `alIniciarRonda`: al inicio de cada ronda (también para pasivas, no solo líderes). P. ej. Chakra de los Seis Caminos: Escudo al aliado más herido.
  - `alMorirEnemigo`: cuando muere **cualquier** enemigo (lo mate quien lo mate). Filtro `teniaAlMorir: <efecto>` = lo que tenía al morir. P. ej. Kratos: se cura 10% si muere un enemigo con Hemorragia.
  - `alRecibirGolpe`: cada **golpe** enemigo que le hace daño (incluye lo absorbido por Escudo). `ctx.recibido` = ese daño. P. ej. Soberano de Latveria de Doom (máx. 2 por ronda).
  - `alRecibirDebuff`: cada vez que **le entra** un debuff (después de pasar Puntería vs Resistencia) aplicado por otro: **una tirada por debuff** (un área con 2 debuffs = 2 tiradas). Lo resistido o sin efecto no cuenta. Se ejecuta como reacción, después de la acción en curso. P. ej. El Príncipe Caído de Lich King: 50% de Congelar a un enemigo al azar (esa Congelación también tira Puntería vs Resistencia).
  - `alRomperCapa`: cada vez que un **golpe** (de cualquiera) rompe una capa de Congelación o Mega Congelación de un **enemigo** del dueño. No cuenta el hielo que se derrite al perder el turno. `objetivo` = el congelado.
  - `alEnemigoAoe`: **antes** de que un enemigo resuelva un movimiento de área (`todosEnemigos`), una vez por movimiento; reacciona antes del daño (p. ej. Dios de la Tiranía de Darkseid: Escudo 50% de su HP máx.).
- **Daño contra un efecto:** una pasiva puede declarar `bonoContra { efecto | [efectos], pct }`: sus golpes hacen +pct a enemigos con ese efecto.
- **Crítico acumulable:** una pasiva puede declarar `acumulaCriticoContra { efecto, valor, valorMega, tope }`: cada golpe a un enemigo con ese efecto suma `valor` (o `valorMega` si es Mega) a Prob. Crítico **y** a Daño Crítico, **para toda la partida**, hasta `tope` cada uno. Se aplica ya en ese golpe. Cuenta el **debuff**, aunque el hielo esté roto. P. ej. Jaina: +5% / +10% con Mega, tope +50%.
- **Rivalidad** (pasiva `rival { bono, max, orgulloAlCritico, orgulloAlRecibirCritico, alMorirRival, transformar: { cargas, hp } }`): al empezar marca a un enemigo como **Rival 👑** (el campeón `id` si está en el equipo enemigo —Goku por defecto, Saitama para Garou—; si no, el de más Daño; con `sinOrgullo` no gana cargas de Orgullo). La marca es de tipo **marca**: no es buff ni debuff (no se limpia, no se disipa, no cuenta para efectos que cuentan debuffs) y se ve con borde dorado. Le hace +`bono` de daño. Gana cargas de **Orgullo Sayajin ⚜️** (máx. `max`, no disipables) cuando su Rival usa un movimiento y con sus críticos (y, si lo indica, al recibir un crítico). Si el Rival muere: +`alMorirRival` de Daño permanente y elige otro Rival. Con `transformar`: se transforma **solo** (una vez) al llegar a esas cargas o al bajar de ese % de HP, al terminar la acción en curso. P. ej. Vegeta.
- **Último aliento** (pasiva `ultimoAliento { transformar, hp }`): la **primera** vez que moriría (por cualquier daño), queda con 1 HP (o `hp` × su HP máx.) y, con `transformar: true`, se transforma al terminar la acción en curso (si sigue vivo). P. ej. Nunca Me Rindo de Naruto.
- **Quema su propia vida** (`drenajePropio` en la pasiva): al final de cada turno propio pierde ese % de su HP máx., sin bajar de 1 HP. P. ej. Modo Barión: 3%.
- **Movimiento de una sola vez** (`unaVez: true`): después de usarlo queda bloqueado el resto de la partida (el panel muestra «✔ Ya usado»), aunque vuelva a esa forma. P. ej. Modo Barión.
- **Revivir** (pasiva `revivir { turnos, hp }`): al morir, vuelve a la vida **N turnos después** (cuentan los turnos de cualquier personaje; el turno en que muere no cuenta) con `hp` × su HP máx., sin buffs ni debuffs. **Una vez por partida**. Si su equipo cae entero antes, la partida termina igual. P. ej. Ermac, Doomsday. Variante `revivir { rondaSiguiente: true, ilimitado, hp }`: revive **al final de la ronda siguiente** a la de su muerte (antes que la reliquia revivir, que así no se gasta); con `ilimitado`, **sin límite de veces**. P. ej. Wukong Invencible: 100% HP, ilimitado. Un esclavo de Frostmourne que cae ya no revive.
- **Velocidad** (pasivas, p. ej. Sharingan Mangekyō de Itachi):
  - Acción `robarVelocidad { pct, tope }`: quita ese % de Velocidad al objetivo y se lo suma al ejecutor, **para toda la partida**, hasta `tope` en total.
  - `danoPorVelocidad { pct, max }`: +pct de daño por cada punto de Velocidad que le saque al objetivo, hasta `max`.
  - `turnoExtraSiMasRapido: true`: si es el personaje **más rápido de todo el campo** al terminar su movimiento, gana 1 turno extra (una vez por ronda).
  - `seguroVsLentos: true`: sus debuffs siempre entran (sin tirada de Puntería) contra enemigos más lentos que él.
  - Movimiento `criticoSiMasRapido`: crítico seguro si el atacante es más rápido que el objetivo (p. ej. Espada de Totsuka).
- **Aura contra efectos** (pasiva `auraContra { efecto | [efectos], pct }`): **todo su equipo** (incluido él) hace +pct de daño a enemigos con esos efectos. P. ej. Saga: +40% contra confundidos o poseídos.
- **Cargas al aplicar** (pasiva `cargasAlAplicar { efectos, efecto, max }`): gana 1 carga cada vez que **le entra** a un enemigo alguno de esos debuffs. Con `transformarConCargas { efecto, cargas, turnos }` se transforma (temporal) al juntarlas, las consume y puede **repetirse** en la partida. P. ej. Dualidad de Géminis: 3 de Oscuridad 🌑 → Saga Oscuro 4 turnos.
  - `transformarConCargas` acepta `soloLider: true`: solo se transforma si es el líder del equipo (p. ej. Antares: con 4 de Destrucción, siendo líder, se convierte para siempre en Antares, Rey de los Dragones).
- **Formas que comparten cooldowns** (`compartirCooldowns: true` en la forma): al transformarse no se reinician los cooldowns (siguen corriendo los mismos). P. ej. la Explosión de Galaxias de Saga.
- **Ciclo de fases** (pasiva `ciclo { efecto, fases: [...] }`, p. ej. los Seis Caminos de Pain): al inicio de cada turno en que **actúa** (no si pierde el turno) pasa a la siguiente fase, en orden fijo y empezando por la primera. La fase activa se ve en la carta como una marca (`camino`, tipo marca: no es buff, no se disipa) con el icono y nombre de la fase. Cada fase puede tener:
  - `alIniciar`: acción al activarse (p. ej. Deva: Reflejar; Animal: `invocarAzar`; Naraka: curar + limpiar).
  - `bonoDano`: +X de daño a sus golpes durante ese turno (no a sus invocaciones). P. ej. Asura +50%.
  - `alFinal`: acción al terminar su movimiento sobre el objetivo principal; en movimientos de área, sobre un enemigo golpeado al azar que siga vivo. Con `alFinalTodos: true`, sobre **todos** los enemigos golpeados que sigan vivos (p. ej. Preta: `robarHpMax` 5%).
  - Movimiento `recorreCiclo: true` (objetivo `azar`): el golpe *i* usa la fase *i* (su `bonoDano`, `alIniciar` y `alFinal` sobre ese objetivo) sin cambiar la fase activa (hoy sin uso).
- **Ignorar Provocación** (movimiento `ignoraProvocacion: true`): puede elegir a cualquier enemigo, aunque haya Provocación o Sigilo. P. ej. Bansho Ten'in de Pain.
- **Sello** (pasiva `sello { nombre, icono, desc, categoria, dano, romper: { hpMenor, muereAliado, recibeCritico }, textoRomper, alRomper }`, p. ej. Arrogancia de Gilgamesh): empieza con ese movimiento **sellado** (no se puede usar; el panel muestra «🔒 Sellado») y con `dano` de modificador a su daño (p. ej. −10%). La carta muestra la marca `sello` con el icono y nombre de la pasiva. Se rompe **para siempre** en cuanto se cumple cualquiera de las condiciones: su HP baja de `hpMenor` × HP máx., muere un aliado o recibe un golpe crítico de un enemigo (y sobrevive). Al romperse: el movimiento queda listo al instante, desaparece el modificador de daño y ejecuta `alRomper` (p. ej. +25% de Daño permanente). Condición `sellado: true/false` para efectos que cambian según el estado (p. ej. Enkidu: Mega Aturdimiento si ya va en serio).
- **Romper Escudo** (movimiento `rompeEscudo: true`): antes de golpear a cada enemigo le destruye **todo** su Escudo (cuenta como perder el Escudo para las pasivas). P. ej. Enuma Elish.
- **Zona** (acción `zona { dur, zona: { nombre, icono, desc, bono, alIniciarRonda, inmortal, textoInmortal } }`, p. ej. Ramesseum Tentyris de Ozymandias): el ejecutor levanta una zona por `dur` rondas (regla general de duraciones; si ya la tiene, se renueva). Es una marca `zona` en su carta (icono y nombre de la zona, rondas restantes; no se disipa). Mientras dure: `bono` se suma a las estadísticas de **todo su equipo** (capa Buffs del desglose; claves como `bonoStat`, p. ej. `dmgPct`, `res`); `alIniciarRonda` se ejecuta al inicio de cada ronda (p. ej. `golpeDirecto` de 40% a todos los enemigos); con `inmortal` su portador no baja de 1 HP (cualquier golpe mortal lo deja en 1). Desaparece al terminar su duración.
- **Regla de diseño — buffs, debuffs y marcas:** los **buffs y debuffs** son solo efectos genéricos que cualquier personaje puede usar. Lo **exclusivo** de un personaje se maneja como **marca** (tipo `marca` en `efectos.js`: con dueño, no se disipa, no se limpia, no cuenta como buff/debuff; p. ej. Rival, Camino, Sello, Zona, Marca Hiraishin) o como **contador** (cargas). Excepciones antiguas a migrar en el balance previo a la beta: Aguja Escarlata (debuff) y Orgullo, Oscuridad, Poder de Grayskull y Poder Robado (tipo buff).
- **Detonar DoT** (acción `detonarDoT { efecto, bonoPorCargas, texto }`): el DoT del objetivo hace **al instante todo el daño que le quedaba** (su valor × rondas restantes, mínimo 1) como daño DoT y desaparece (las Quemaduras inextinguibles hacen el daño pero se quedan). Con `bonoPorCargas`, +X por cada carga consumida por el movimiento (`consumeCargas`). P. ej. Aliento de la Destrucción de Antares.
- **Daño por cargas** (pasiva `danoPorCargas { efecto, pct }`): +pct de daño por cada carga de ese contador (p. ej. Destrucción de Antares: +3% cada una, máx. 10).
- **Bono por aliados que aplican X** (pasiva `bonoPorAliadosQueAplican { efecto, max, bono }`): al inicio cuenta cuántos aliados tienen algún movimiento o pasiva (en cualquier forma) que aplica ese efecto; mientras el portador viva, **todo su equipo** gana `bono` × ese número (hasta `max`), como un líder (capa Líder del desglose). P. ej. Legión de la Destrucción de Antares: +8% Daño y +8% HP máx. por aliado quemador.
- **Enemigo jurado** (pasiva `enemigoJurado { id, bono }`): +bono de daño contra ese personaje concreto si está en el equipo rival; se le pone la marca Rival 👑 desde el inicio. P. ej. Antares ↔ Sun Jin Woo (+20% en ambos sentidos).
- **Carga sobre el enemigo** (pasiva `cargaEnemigo { marca, max, alMax, texto }`): cada golpe del portador deja 1 carga de su marca (contador con dueño, no es debuff) en el enemigo; al llegar a `max` se reinicia y ejecuta `alMax` sobre ese enemigo (p. ej. Sobrecarga de Baran: Aturdido con `irresistible`). Movimiento `bonoPorMarca { marca, pct, consume }`: +pct por cada carga de SU marca en el objetivo; con `consume` las quita (y ese golpe no deja carga nueva). Condición `objetivoMarcaMin { marca, min }` (con `cuando: 'antes'`, que ahora respeta condiciones).
- **Rayo que salta** (movimiento `salta { veces, pct, texto }`): después de golpear al objetivo, salta a `veces` enemigos distintos (al azar) con otro %. P. ej. Cadena de Relámpagos de Baran.
- **Rebote en cadena** (movimiento `rebota { hpMenor, texto }`): si el golpeado queda con `hpMenor` o menos de HP (o cae), el ataque (mismo %) pasa a otro enemigo al azar que **no haya golpeado en esta ejecución**; se repite mientras se cumpla. P. ej. Rayos Omega de Darkseid.
- **Escala mixta** `escala: 'danoHp'`: base = 60% del Daño + 40% del HP ÷ 7.5 (p. ej. Daño 100 y HP 700 → 97.3; con 180% → 175.2).
- **Reanimar** (acción `reanimar { cantidad, hp, marca, inmortal, textoInmortal, alGolpear }`): revive hasta `cantidad` aliados caídos al azar (no los que ya van a revivir solos) con `hp` × su HP máx., como una resurrección normal, y les pone la marca. Con `inmortal`, no pueden morir (se quedan en 1 HP) **mientras viva quien los reanimó**; si cae, vuelven a ser mortales. `alGolpear`: acción en cada golpe del reanimado sobre un enemigo. Movimiento `requiereAliadoCaido: true`: no se puede usar si no hay aliados caídos (el panel muestra «⚰️ Sin aliados caídos»). P. ej. Edo Tensei de Orochimaru.
- **Marca a los aliados que aplican X** (pasiva `marcaAliadosQueAplican { efecto, marca, bono }`): al empezar la partida, el portador y cada aliado con algún movimiento o pasiva que aplica ese efecto reciben la marca, con un `bono` de estadísticas que dura toda la partida (capa Buffs del desglose; se pierde si el aliado muere y revive). Cualquier marca con `bono` suma esas estadísticas. P. ej. Sello Maldito del Cielo de Orochimaru (+15% Daño, +12% HP, +10% Velocidad a los envenenadores, incluidos los que envenenan desde su pasiva, como Loki).
- **Máximo de Venenos del equipo** (pasiva `venenoMax: N`): mientras el portador viva, los Venenos que aplique su equipo se acumulan hasta N en vez de 5 (p. ej. Veneno de Manda de Orochimaru: 8).
- **Clones** (pasiva `clones { efecto, iniciales, texto, alAbsorber }`, contador): empieza con `iniciales` clones. Cada clon **absorbe por completo un ataque enemigo** contra él (todo el movimiento sobre ese objetivo: daño y efectos), se gasta y ejecuta `alAbsorber` sobre el atacante. Se ganan con `cargasAlAplicar` (p. ej. al aplicar Aturdimiento o Miedo). No absorbe DoT ni daño por efecto. P. ej. Clones de Cuervo de Itachi (máx. 3; 40% de Miedo al atacante).
- **Marcas con dueño** (acción `marcar { marca, dur, prob }`): pone la marca en el objetivo sin tirada de Puntería; si ya tiene esa marca del mismo dueño, renueva la duración. Pasiva `consumeMarca { marca, turnoExtra, maxPorRonda, alConsumir, texto }`: al golpear a un enemigo con **su** marca (puesta en un movimiento anterior, no en el mismo) la consume, ejecuta `alConsumir` y, con `turnoExtra`, gana un turno extra (hasta `maxPorRonda` por ronda, 1 por defecto). Movimiento `criticoSiObjetivoTiene: id`: crítico seguro si el objetivo tiene ese efecto o marca. P. ej. Minato (Marca Hiraishin).
- **Cooldown inicial propio** (`cdInicial` en un movimiento): con cuánto empieza la partida en vez del general (Over = 2). P. ej. Explosión de Galaxias: empieza en 7.
- **Golpe por % del HP del objetivo** (movimiento `baseHpObjetivo { pct, porDano }`, con `pct: 1` como marca de que golpea): la base de cada golpe es pct × HP máx. del objetivo (jefes y mini-jefes: su HP de referencia) × (1 + Daño final / porDano). Es un golpe normal: crítico, esquiva, bloqueo, Armadura, auras y bonos aplican. Con Mega Provocación el tanque recibe un solo golpe calculado con la suma del HP de **todos** los enemigos (dividida entre los tanques si hay varios). P. ej. Explosión de Galaxias de Saga: 25%, porDano 1000 (Daño 250 → ×1.25), y después `danoRepartido base 'danoCausado'` reparte otra vez todo el daño causado.
- **Protector** (pasiva `protector { pct, cargas: { efecto, max } }`): mientras no tenga un Control que le quite el turno, recibe **en lugar** de su aliado ese % de cada **golpe** enemigo (ya mitigado por el aliado; luego aplica su propia Armadura y reducciones; se ve como daño amarillo). Cada vez gana 1 carga de ese tipo. P. ej. Protector de Eternia de He-Man: 25%, Poder de Grayskull ⚡ (máx. 5).
- **Castigador de buffs** (pasiva): `cargasPorBuffEnemigo { efecto, max }` = cada buff que **recibe** un enemigo (por la vía normal; no los robados ni transferidos) le da 1 carga de ese tipo (p. ej. Poder Robado 💀 de Skeletor, máx. 10). `bonoPorBuffsObjetivo { pct, max }` = +pct de daño por cada buff activo del objetivo (sin contar invocaciones), hasta `max`.
- **Efectos permanentes:** una pasiva puede declarar `efectosPermanentes: [ids]`: el personaje empieza con ese efecto **toda la partida** (sin duración, se ve con ∞). No se puede disipar ni robar, y otra aplicación del mismo efecto no lo cambia. P. ej. Lich King: Provocación permanente.
- **Efecto propio persistente:** una pasiva puede declarar `efectoPropio: { id }` (p. ej. Shinobu con Veneno): el personaje empieza la partida con ese efecto aplicado a sí mismo y, si se le termina o se lo limpian, se le vuelve a aplicar al inicio de la ronda siguiente. A diferencia de `efectosPermanentes`, es un efecto normal (con su duración y su daño). Los movimientos pueden preguntar por él con la condición `propioTiene: <efecto>` (el que ejecuta lo tiene).
- **Reducción para el equipo:** una pasiva puede declarar `reduccionAliados { pct, salvoSi }`: todo su equipo (incluido él) recibe −pct de **todo** el daño mientras viva y no tenga el efecto `salvoSi` (p. ej. Loki: −20% salvo con Desgaste).
- **Reducción propia:** una pasiva puede declarar `reduccionPropia { categoria, pct }`: reduce el daño de esa categoría que recibe **él mismo** (p. ej. Aldebarán: −15% de golpes). Se suma a la de líderes (tope 90%).
- **Cargas:** una pasiva puede declarar `cargasAlRecibirGolpe { max }`: cada golpe de un enemigo le da 1 carga (Furia Dorada 🐂, se ve en su carta con el número), hasta `max`. Con un Control que le quite turnos no gana cargas. Las cargas **no se pueden disipar** (`noDisipable`).
- **Debilidad a un DoT:** una pasiva puede declarar `debilidadA { efecto | [efectos], pct }`: recibe +pct de daño de esos DoT (se aplica después de las reducciones; incluye detonaciones y `activarDoT`). P. ej. Venom: +30% de Quemadura (el simbionte es débil al fuego).
- **Robo contra un efecto:** una pasiva puede declarar `roboSiObjetivoTiene { efecto, pct }`: al atacar a un enemigo que **ya tenía** ese efecto, le roba pct de su HP máx. (una vez por movimiento y objetivo, aunque haya golpe extra).
- **Robo de vida:** una pasiva puede declarar `roboVida: X`: cada golpe cura X × daño causado (incluye lo absorbido por escudos). Es curación normal.
- **Inmunidades:** una pasiva puede declarar `inmuneA` con ids o etiquetas de efectos (p. ej. Sun Jin Woo: Veneno). Excepción: la etiqueta `'Control'` no bloquea la Congelación, solo le quita el hielo (ver Congelación).
- **Reacciones:** si una pasiva responde a la acción de otro con un movimiento propio (`usarMovimiento`), espera a que termine el movimiento en curso (o el ataque de la invocación) y se ejecuta después.
- **Probabilidad de una pasiva:** `prob` (p. ej. 0.5): si falla, no se activa ni gasta su uso de la ronda. Con `unaVezPorMovimiento: true` solo se intenta una vez por movimiento aunque golpee varias veces (p. ej. Rhaenys).
- **Límite:** una pasiva puede declarar `maxPorRonda`. Con `soloSiCura: true`, una pasiva de curación no se activa ni gasta uso si ningún destino puede recibir curación (HP lleno).
- **Quemadura débil (`noRenueva`):** una Quemadura es *débil* si su % final (con el Daño DoT de quien la aplica) es **menor** que el de la Quemadura activa. Se fusiona igual (+10% de la débil), pero si la acción tiene `noRenueva`, **no alarga la duración**. Hoy solo la usa Rhaegal.
- **Condiciones:**
  - `objetivoTiene: <efecto>`.
  - `rompioMega: true` (en efectos `final`): algún golpe del movimiento rompió una capa de **Mega** Congelación. P. ej. Anillo de Hielo de Jaina.
  - `objetivoConBuff: true`: el objetivo tiene algún buff activo (sin contar invocaciones).
  - `equipo: { tipo | categoria, min }`: el ejecutor lleva esas reliquias (p. ej. Over de Kratos con Lanza).
  - `enemigosCon: { efectos, min }`: al menos `min` enemigos tienen alguno de esos efectos (p. ej. Furia Espartana: Letalidad si 2+ sangran).
  - `objetivoTeniaAntes: <efecto>` o `[efectos]`: el objetivo tenía ese efecto (o **alguno** de la lista) **antes** del movimiento. Importa con Congelación, porque el golpe rompe la capa. P. ej. Agonía de Escarcha: Posesión solo si ya estaba congelado.
  - `algunGolpeadoTenia: <efecto>`: al menos un objetivo golpeado (no bloqueado) lo tenía.
  - `objetivoEliminado`: el objetivo principal del movimiento murió (p. ej. turno extra de la Fatality).
  - `objetivoMasHpQueYo`: el objetivo tenía **más HP actual** que el atacante (se mide antes del golpe).
  - `invocacionesMin: N`: el ejecutor tenía al menos N invocaciones activas al usar el movimiento.
- **Duraciones:** las fichas pueden decir "turnos", pero todo dura **rondas**.
- **Bonos acumulables:** `bonoPorSobreviviente` (+X% al movimiento por cada enemigo que sobrevive; permanente). Los temporales deben indicar su duración.

## 9. Invocaciones

- Son un **buff con etiqueta Invocación** del invocador. No ocupan espacio y no se les puede atacar.
- Se pueden **Disipar** y desaparecen si muere el invocador.
- Todo lo que hacen escala con las **estadísticas del invocador**.
- **Reglas generales (todos los invocadores):**
  - Máximo **3 activas**.
  - **Sin repetidas**: en invocaciones al azar, si sale una ya activa se vuelve a tirar. Invocar un tipo ya activo lo renueva, salvo que su `max` permita varias (Dragones ×3).
  - **`renueva: true`** (en `invocarAzar`): si sale una ya activa, **se renueva** en vez de volver a tirar, para que se cumplan los pesos de la tabla. Lo usa Daenerys (Rhaegal 40%, Viserion 35%, Drogon 25%).
  - Si ya hay 3, la nueva **reemplaza a la de menor duración restante**.
  - **Duración = veces que actúa:** "dura N" = actúa **N veces**. Sigue la regla general de duraciones: si se invoca (o se renueva) cuando su invocador ya actuó o está actuando en la ronda, no pierde duración al final de esa ronda.
- **Cada invocación es un mini-personaje:**
  - `acciones`: lo que hace **cada turno**, automáticamente después del turno de su invocador, desde el turno siguiente a aparecer.
  - `alAparecer`: lo que hace **una vez** al ser invocada.
  - Una acción es un `golpe` (con `pct`, `golpes`, `efectos` y `elegir`: `menorHp` · `azar` · `todos` · `masFuerte`) o cualquier acción universal (curar, escudo, robarHP, efecto, limpiar…).
- **Rareza** (Común, Raro, Especial, Épico, Legendario): se ve en el color del borde de su medallón.
- **Invocar al azar** (`invocarAzar`): usa una tabla de pesos y puede filtrar por rareza.
- **Potenciar** (`potenciarInvocaciones`): todas actúan de inmediato (`veces`: cuántas veces, por defecto 1) con un multiplicador de `potencia` opcional y, si se indica, renuevan su duración al terminar. Dominio del Monarca: 2 veces al 100%.
- `desatar`: todas las invocaciones de un tipo atacan a todos los enemigos y se retiran (Dracarys).

### Sombras de Sun Jin Woo (tabla `sombras`)
| Sombra | Rareza | Peso | Dura | Rol |
|---|---|---|---|---|
| Iron | Común | 26 | 2 | 25% a un enemigo al azar + Escudo 50% al aliado más herido |
| Igris | Común | 26 | 2 | 45% al enemigo con menos HP |
| Shadow Ming Byung | Raro | 18 | 2 | Cura 15% HP máx. al aliado más herido · al aparecer: limpia 1 debuff a cada aliado |
| Kaisel | Raro | 15 | 2 | Roba 5% HP máx. a 2 enemigos al azar (puede repetir) y cura al invocador |
| Beru | Épico | 9 | 2 | 2×30% + Sangrado o Veneno |
| Bellion | Épico | 5 | 2 | 35% al enemigo más fuerte · al aparecer: Aturdimiento a hasta 3 enemigos distintos |
| Kamish | Legendario | 1 | 1 | 50% a todos · al aparecer: 150% a todos + Miedo |

### Esfinge Wehem-Mesut (Ozymandias, la invoca su Especial)
| Invocación | Rareza | Dura | Rol |
|---|---|---|---|
| Esfinge Wehem-Mesut | Épico | 2 | 50% al enemigo más fuerte + Protección (1 ronda) al aliado más herido |

### Marioneta del Tercer Kazekage (Sasori, la invoca su Especial)
| Invocación | Rareza | Dura | Rol |
|---|---|---|---|
| Marioneta del Tercer Kazekage | Épico | 3 | Arena de Hierro: 60% a todos los enemigos + 60% de Veneno a cada uno |

### Criaturas del Camino Animal de Pain (tabla `animalesPain`)
| Criatura | Rareza | Peso | Dura | Rol |
|---|---|---|---|---|
| Ciempiés Gigante | Común | 22 | 2 | 40% a un enemigo al azar + 35% de Aturdir |
| Camaleón Gigante | Común | 22 | 2 | 45% al enemigo con menos HP · al aparecer: Pain gana Sigilo (2 rondas) |
| Buey Gigante | Raro | 18 | 2 | 70% al enemigo más fuerte |
| Rinoceronte Gigante | Raro | 16 | 2 | 30% a todos · al aparecer: Escudo 10% del HP máx. de Pain |
| Pájaro Taladro | Épico | 12 | 2 | 55% a un enemigo al azar + 40% de Debilitar (2 rondas) |
| Perro Cerbero | Épico | 10 | 2 | 35% a un enemigo al azar · 50% de dividirse cada turno (otro Perro, máx. 3) |

### Monstruos de Marik Ishtar (tabla `monstruosMarik`)
| Monstruo | Rareza | Peso | Dura | Rol |
|---|---|---|---|---|
| Revival Jam | Común | 24 | 3 | 60% a un enemigo al azar + Agotar (2 rondas) |
| Dios Egipcio de Slime | Común | 24 | 3 | 65% a un enemigo al azar + −5 de Puntería permanente (hasta −25) |
| Rueda de las Pesadillas | Raro | 18 | 3 | 65% a un enemigo al azar + 30% de Aturdir |
| Cofre de las Pesadillas | Raro | 16 | 3 | 60% a un enemigo al azar · al aparecer: 50% de Confusión (2 rondas) a 2 enemigos |
| Lava Golem | Épico | 10 | 3 | 75% a un enemigo al azar · al aparecer: 5% de la suma del HP máx. enemigo, repartido al azar |
| Huevo del Sol | Épico | 8 | 3 | No ataca · al aparecer: 60% de Quemadura Solar (2 rondas) a cada enemigo |
| Dragón Alado de Ra | Legendario | — | 3 | Solo con el Over de Marik (sacrificio). 100% a cada enemigo; +1 turno si golpea a alguien con Quemadura Solar (1 vez por turno). `protegida`: ninguna invocación lo reemplaza |

## 10. Líder

- La casilla de líder es la **primera de izquierda a derecha** y hay **un líder por equipo**.
- Solo funciona si el personaje de esa casilla tiene habilidad de líder. Termina si el líder muere.
- Las habilidades de líder que afectan a "los aliados" **incluyen al propio líder** (p. ej. Gakido protege también a Madara).
- **Piezas de líder disponibles:**
  - `reduccion { categoria, pct }`: reduce el daño recibido por los aliados.
  - `bonoPorEfecto { efecto, stat, valor }`: todo su equipo gana +valor a esa estadística por cada **enemigo** con ese efecto (p. ej. Daenerys: +4% Puntería por enemigo quemado). También como **pasiva** (solo para él): p. ej. Mundo Transparente de Yorichi, +5% de Daño Crítico por cada enemigo con Quemadura Solar.
  - `bonoDano`: los aliados ganan +X% de Daño (p. ej. Scorpion: +15%).
  - `bonoStat { stat: valor }`: los aliados ganan esos puntos fijos (p. ej. Thor: +15% Armadura).
  - `acumulaPorDoT { tipo, stat, valor }`: cada vez que un **enemigo** recibe daño de ese DoT, los aliados ganan +valor en esa estadística, **sin tope**. Se pierde si el líder muere (p. ej. Scorpion: +2% Daño Crítico por cada daño de Quemadura).
  - `bonoCriticoContra { efecto, critRate, critDmg }`: los aliados ganan esos puntos de Prob. y Daño Crítico al golpear a un enemigo con ese efecto (p. ej. Sub-Zero: +15%/+15% contra congelados).
  - `alIniciarRonda { acción }`: al empezar cada ronda ejecuta una acción universal (p. ej. Shaka: Escudo 12% de su HP máx. al aliado con menor % de HP).
  - `bonoDanoConEscudo: X`: los aliados que tengan Escudo hacen +X de daño (p. ej. Dios Emperador Doom: +15%, junto con +10% de HP máx.).
  - `bonoContraConBuff: X`: los aliados hacen +X de daño a enemigos con algún buff (p. ej. Señor de la Montaña de la Serpiente de Skeletor: +10%).
  - `alRecibirCritico { acción }`: cada vez que un aliado recibe un golpe crítico de un enemigo y sobrevive, el líder ejecuta la acción sobre ese aliado (p. ej. `bonoPermanente dmgPct .05, tope .25`; hoy sin uso).
  - `bonoContraControl: X`: los aliados hacen +X de daño a enemigos con algún efecto de etiqueta Control (p. ej. Rey de los Demonios de Baran: +15%).
  - `alMorirEnemigo { acción }`: cada vez que muere un enemigo, el líder ejecuta la acción (p. ej. Tesoro del Rey de Gilgamesh: `bonoPermanente critDmg .05, tope .25` a todos los aliados).
  - Destino `aliadoMasLento` (p. ej. Voluntad del Cuarto Hokage de Minato: Celeridad 1 ronda al aliado más lento al inicio de cada ronda).
  - `bonoStat` con `hpPct` (u otra estadística con `Pct`): % sobre la estadística base (p. ej. Dios Emperador Doom: +15% HP máx. a todo el equipo, incluido el líder). Si el líder muere, el bono se pierde y nadie queda con más HP que su nuevo máximo.
  - `alMorirAliado { acción }`: cada vez que cae un aliado (no invocaciones), el líder ejecuta la acción con `objetivo` = el caído (p. ej. Señor Supremo de Apokolips: `ganarHpMax base 'hpMaxObjetivo', curar`).
  - `alAplicar { efecto, accion }`: cada vez que su equipo **acierta** ese debuff en un enemigo (incluye pasar a Mega), **quien lo aplicó** ejecuta la acción sobre ese enemigo. P. ej. Carcelero de los Malditos de Lich King: robar 5% del HP máx. al congelado.
  - `alAplicar { efecto, stat, valor }`: cada vez que su equipo **acierta** ese debuff en un enemigo, un aliado al azar (puede ser el líder) gana un bono **permanente e invisible** a esa estadística. No es un buff y no se puede disipar.

- **Sucesión de liderazgo** (pasiva `sucesorDe { id, texto, alSurgir: [acciones] }`): si el líder de su equipo es el personaje `id` y cae, este aliado (si tiene habilidad de líder y sigue vivo) **surge como nuevo líder**: su habilidad de líder se activa desde ese momento (corona y resplandor en su carta) y ejecuta las acciones de `alSurgir`. Funciona en cualquier equipo y modo donde los líderes estén activos (en Campaña, solo Brutal). P. ej. Obito tras Pain: limpia todos los debuffs aliados, disipa todos los buffs enemigos (sin tirada) y cura 30% del HP máx. a sus aliados.

## 12. Transformaciones

- Un **estado** del personaje (no es buff): no se puede Disipar ni Limpiar.
- **Duración:** temporal (`turnos: N`, en turnos propios; el turno en que se transforma no cuenta y uno perdido por Control sí) o **permanente** (sin `turnos`: no vuelve atrás; la carta muestra ∞).
- **Cadenas:** una forma puede tener su propia `transformacion` (Goku → Super Sayajin → Super Sayajin 3).
- **Qué reemplaza la forma:** estadísticas base y extra (los bonos de la ficha anterior **no se suman**), los 3 movimientos y la pasiva.
- **Qué se conserva:** el % de vida, buffs, debuffs, escudos, invocaciones, bonos permanentes y la habilidad de **líder**. Los buffs, debuffs y bonos se aplican sobre las estadísticas base de la nueva forma.
- **Cooldowns:**
  - Los de la forma empiezan listos, salvo su Over, que empieza con su **cooldown completo**.
  - Los de la forma base siguen bajando durante la transformación.
- **Al terminar,** vuelve a la forma base.
- **Imagen:** va en `assets/originales/transformaciones/`, con el nombre de la forma.
- **Visual:**
  - Al transformarse: carga de energía, explosión, giro de la carta y el nombre de la forma en grande.
  - Mientras dura: marco que late en el color de la forma, partículas en los bordes y un contador de turnos.
  - Al revertir: giro entre humo.

## 11. Imágenes

- Van en `prototipo/assets/originales/<personajes|invocaciones|transformaciones|reliquias>/`.
- El nombre del archivo es el nombre de la ficha.
- Se optimizan con `python herramientas/optimizar_imagenes.py`.
- **Fondo negro u oscuro:** se recorta como cualquier color liso y la figura queda sólida (p. ej. Viserion).
- **Espíritus** (opcional): si una invocación debe verse como un espíritu brillante, se agrega su nombre a `LUMINOSAS` en el optimizador (conserva el fondo negro) y lleva `luminosa: true` en su ficha: se dibuja en modo "pantalla", el negro desaparece y la figura brilla **translúcida**. Hoy ninguna lo usa.
- **Reliquias:** el arte se genera con IA (Leonardo.ai, estilo pintado: objeto centrado, armas en diagonal, fondo oscuro con humo y runas tenues, sin marco ni texto) y va en `assets/originales/reliquias/` con el nombre o id de la reliquia. `python herramientas/marcos_reliquias.py` lo recorta (3% por lado), lo monta dentro de un **marco de metal labrado dibujado por código, del color de su rareza** (resplandor exterior del mismo color, borde interior luminoso, esquinas labradas y una joya facetada arriba a la derecha) y guarda `assets/reliquias/<id>.webp` (512×512). Las **Legendarias** tienen el resplandor más intenso y destellos dorados. La ficha de la reliquia lleva `imagen`. En el panel, los espacios de reliquia (cuadrícula de 3) **solo muestran la imagen**; nombre, tipo y stats salen en la carta al pasar el cursor o al tocar. Espacio bloqueado: 🔒 (el costo sale al pasar el cursor); vacío: ＋; reliquia sin imagen todavía: su nombre con borde del color de su rareza. `--muestra` guarda los 5 marcos vacíos en `herramientas/marcos/`.

## 13. Pantallas y construcción de equipos

- **Flujo:** Lobby → Construcción de equipo → presentación VS → Partida → Resultado (Revancha · Cambiar equipo · Menú). El botón "atrás" del navegador/celular vuelve entre pantallas; salir en plena partida la abandona (🏠 pide confirmación).
- **Lobby:** modos de juego. Activo: **Partida rápida** (contra la IA). Próximamente: Campaña, Multijugador, Hordas, Jefe de Raid, Arena.
- **Equipos:** siempre **5** personajes, sin repetir dentro del mismo equipo (sí se puede repetir entre tu equipo y el rival). La **primera casilla es el líder**; la pantalla muestra qué habilidad de líder quedará activa o avisa si no hay.
- **Rival:** *Aleatorio* (5 al azar entre los oficiales) o *Construir* (lo armas tú, útil para probar balance).
- **Galería:** solo personajes oficiales; los de prueba están ocultos. Filtros por rol. La "i" abre la ficha completa (estadísticas base sin reliquias, líder, pasiva, movimientos y transformaciones).
- **Elegir objetivo (movimientos de un objetivo):** las cartas del lado apuntado que **no se pueden elegir** (por Provocación, Sigilo o Incitar) se ven en **blanco y negro y translúcidas** (en celular solo se oscurecen, sin filtro), y las válidas crecen un 5% con su borde pulsando. Si el jugador toca una bloqueada, la carta tiembla y aparece el motivo: «🛡️ Provocación: debes atacar a X», «👻 Sigilo: no se puede elegir» o «🗣️ Incitado: solo puede atacar a X». Si el movimiento ignora Provocación (`ignoraProvocacion`), no se apaga nadie y la barra de ayuda lo indica. Cancelar (Esc o tocar el movimiento otra vez) devuelve todo a la normalidad.
- **Registro de personajes:** `js/datos/personajes/index.js` (`OFICIALES`). Toda ficha oficial nueva se agrega ahí y aparece sola en la galería.
- **Técnica:** los menús son HTML (`js/ui/menu.js`, `menu.css`); la batalla sigue en Pixi. Una partida nueva después de otra **no recarga la página**: se limpia la anterior (cartas, efectos, textos, animaciones pendientes, registro y resultados). Así el audio sigue activo y no hay que volver a tocar la pantalla para que suene.
- **Fondos animados (videos):** una sola capa detrás de las pantallas, con un grupo de videos por pantalla en `js/datos/fondos.js`. Al entrar a una pantalla se elige uno al azar de su grupo (sin repetir el anterior); si el grupo no cambia, el video sigue sin reiniciarse. **menu:** menú de inicio. **equipo:** construcción de equipos y la presentación **VS** (también el VS de Revancha), con un velo más oscuro; se apaga al entrar a la partida. Siempre en silencio y con un velo oscuro para que se lea lo de encima. Para agregar uno: copiar el video (MP4) a `assets/menu/` y agregar su línea en el grupo. Si viene "de lado" (contenido horizontal en un cuadro vertical), se indica `girar: 90` o `-90` y el juego lo endereza. Si el navegador no lo deja arrancar solo, se reintenta al volver a la ventana o al primer toque.

## 14. Sonido

- **Registro universal:** `js/datos/sonidos.js`. Cada evento de la batalla y de la interfaz tiene un nombre (la lista completa está al inicio del archivo). Si el evento tiene **archivo**, suena; si no, queda en **silencio**. No hay sonidos sintetizados.
- **Efectos con archivo** (`assets/audio/sfx/`): botones (incluidos los movimientos disponibles), golpes (normal, crítico más fuerte y golpe al escudo más suave), Curación, **Limpieza** (`limpiar.mp3`, al limpiar a un personaje, junto con su efecto visual), **Robar HP** (`robo.mp3`, junto con la estela de partículas), **Escudo de HP** (no confundir con el futuro buff Escudo Sagrado), Quemadura, Veneno, Congelación (al aplicarse y al perder el turno congelado), **Over** (al ejecutarlo, junto con su banner), transformación e invocaciones (la Legendaria más fuerte).
- **Sonido del disparo según lo que aplica** (`SONIDO_DISPARO` en `juego.js`): un golpe que aplica (o propaga) **Quemadura** suena a **bola de fuego** (`fuego`, archivo `fuego.mp3`) en vez del sonido normal del movimiento. A distancia suena cuando sale el proyectil; cuerpo a cuerpo, al empezar la embestida. Los **golpes de hielo** suenan a **ráfaga de hielo** (`disparoHielo`, archivo `disparo-hielo.mp3`), con la misma regla de momento: los que aplican **Congelación** (Sub-Zero, Camus) y los marcados con `elemento: 'hielo'` en la ficha (Lich King y Jaina). El campo `elemento` del movimiento (`'fuego'` o `'hielo'`) tiene prioridad y sirve para ataques temáticos que no aplican el efecto. **Cualquier otro golpe a distancia** suena a **swoosh** (`disparo`, archivo `disparo.mp3`) cuando sale el proyectil; los cuerpo a cuerpo sin Quemadura, los de apoyo y los ataques de invocaciones no lo usan. El motor manda en el evento `movimiento` los campos `golpea` y `aplica` (efectos que el movimiento aplica o propaga). Hoy: Sol Ascendente y Purgatorio (Rengoku), Dracarys (Daenerys), Fatality: Cráneo Incendiario (Scorpion), Llamarada de Meleys (Rhaenys) y Amaterasu (Sasuke).
- **Opciones por sonido:** `v` volumen, `dur` segundos máximos (con desvanecimiento), `var` variación de tono, `gap` tiempo mínimo entre repeticiones, `duck` baja la música mientras suena. Los archivos se precargan al primer toque.
- **Música** (`assets/audio/`): `menu.mp3` (lobby y equipos, en bucle) y `batalla-1/2/3.mp3` (uno al azar en cada partida, en bucle). La de batalla empieza **2 segundos después** de tocar Listo o Revancha. Al terminar la partida se va la de batalla y suena `victoria.mp3` o `derrota.mp3`; la del **menú** entra **2 segundos después de que aparece la ventana de resultados**, para que no se empalmen (el empate solo tiene la del menú). Si se da Revancha antes, la del menú ya no entra. Al empezar otra partida, Victoria/Derrota se cortan. Transición suave entre pistas.
- **Ajustes (🔊):** volumen de Música y de Efectos y Silenciar todo, guardados por dispositivo. Los navegadores solo dejan sonar después del primer toque del jugador.

## 15. Cinemática de Over

- Al ejecutar un **Over**, antes de que ocurra cualquier cosa: la pantalla se oscurece, la **carta del personaje** (con su HP, Daño y Velocidad actuales) vuela al centro y crece con un aura y rayos del color del Over, aparece "— OVER —" y el **nombre del movimiento**, y la carta regresa a su lugar.
- **Solo cuando la cinemática termina** ocurre el Over: transformaciones con su propia animación, golpes, efectos. El primer golpe del Over sacude la pantalla.
- Suena el sonido de Over y la música baja mientras dura.
- Los Overs **rivales** van un 25% más rápido. **Tocar la pantalla** la acelera. En ⚙️ Ajustes: **"Cinemática de Over rápida"** (el doble de rápida), guardado por dispositivo.


## 16. Pantalla de resultados

- Al terminar la partida aparece **Victoria**, **Derrota** (en rojo) o **Empate** (en gris), con la **ronda** final y la **duración** (y "Límite de rondas" si terminó así). El empate detiene la música sin pista propia por ahora.
- **Recompensas**: caja lista para futuros modos. Partida rápida no da premios y muestra "Esta partida no otorga recompensas". Un modo que dé premios pasa una lista `[{ tipo, cantidad, rareza?, nombre? }]` (tipos en `js/datos/recompensas.js`: oro, reliquia, fragmento, llave, runa, experiencia; color según rareza).
- Pestañas **Tu equipo / Rival**. Cada carta muestra, con barras animadas y números que suben contando:
  - ⚔️ **Daño**: daño real causado a enemigos (HP + Escudo), **sin el sobrante** del golpe que mata.
  - 🛡️ **Escudo**: Escudo de HP otorgado.
  - 💚 **Curación**: solo lo que realmente sanó (no cuenta la curación con HP lleno).
  - 🎯 **Daño recibido**.
  - ☠️ **Eliminaciones**: de quien hizo el último daño.
- **DoT** (Quemadura, Veneno, Sangrado, Hemorragia, Bomba, Quemadura Solar): el daño es de **quien lo aplicó**; si varios Venenos son de distintos personajes, se reparte. Si alguien **activa** (detona) un DoT, el daño es de quien lo activa. Lo copiado con **Propagar** es de quien propaga.
- **Invocaciones** suman al personaje que las invocó.
- El daño entre aliados (Confusión, Posesión) no cuenta como daño causado.
- **MVP** 👑 por equipo: Daño + Escudo + Curación + ½ Daño recibido + 150 por eliminación.

## 17. Starter Packs (clasificación de campeones)

Pantalla: al iniciar sesión por primera vez (ver sección 19).

- Cada campeón puede declarar en su ficha `starter: '<id>'`: es **exclusivo** de ese pack temático. Sin `starter`, es **libre**.
- Registro en `js/datos/starters.js`:
  - 🔥 **Blazing Legion** (`blazing`): Quemadura.
  - ❄️ **Frostborn Vanguard** (`frostborn`): Congelación y Mega Congelación.
  - 🧪 **Noxious Alliance** (`noxious`): Veneno.
- Un starter pack da **3 campeones de su tema** + **2 al azar** entre los libres y los de su propio tema. **Nunca** salen exclusivos de otro pack.
- Funciones listas: `exclusivosDe(id)` y `elegiblesAleatorios(id)`.
- Clasificación actual:
  - **Blazing:** Alexstrasza, Rhaenys Targaryen, Rengoku, Daenerys Targaryen, Scorpion, Antares, Ghost Rider.
  - **Frostborn:** Sub-Zero, Lich King, Jaina Proudmoore, Camus (4 exclusivos: el pack saca 3 al azar). ⚠️ Simulación 2026-10-09: Frostborn 67.7% contra equipos al azar; Blazing 33.5% y Noxious 39.0% (sus exclusivos son de los campeones más débiles). Revisar en el pase de balance antes de abrir el juego.
  - **Noxious:** The Joker, Reptile, Loki, Milo, Orochimaru, Sasori.
  - **Libres:** Goku, Sun Jin Woo, Shaka, Batman, Aldebarán, Thor, Madara.
- Al crear un campeón nuevo se decide si es exclusivo de algún pack.

## 18. Sobres de la tienda

Registro en `js/datos/sobres.js` (nombre, tema, ícono y color). La apertura real la hace el servidor (`abrir_sobre`); la función local queda para pruebas.

- Cada campeón declara en su ficha `sobres: [...]`: puede estar en **varios**. Los campeones de los Starter Packs **también** están en sobres; el Starter Pack es un arranque único, no se compra.
- **Sobres actuales** (`activo: true/false` = si se ven en la tienda; por temporada):
  - 🩸 **Bloodline Awakening** (`bloodline`): Sangrado y robo de vida. Hoy: Madara, Scorpion, Kratos, Sasuke, Milo, Carnage, Iori, Poison Ivy, Sukuna y otros (13).
  - 🌑 **Phantom of Chaos** (`phantom`): sombríos y caóticos (17): Madara, Sun Jin Woo, Batman, The Joker, Doctor Doom, Skeletor, Saga, Itachi, Baran, Obito, Deidara, Doomsday, Meliodas, Tengen, Sukuna, Anakin Skywalker, Pain.
  - ✨ **Sacred Aegis** (`sacred`): divinos, sagrados y mitológicos. Hoy: Alexstrasza, Shaka, Aldebarán, Thor, Loki, Kratos, Wukong.
  - 💪 **Unbreakable Force** (`unbreakable`): campeones de **todos** los sobres (más barato: 40,000 contra 50,000 de los temáticos).
  - 🔥 **Lords of the Flames** (`flames`), ❄️ **Winter Storm** (`winter`) y 🧪 **Toxic Nightmare** (`toxic`): Quemadura, Congelación y Veneno; los mismos campeones que los Starter Packs Blazing, Frostborn y Noxious (2026-11-07). **Regla:** todo campeón nuevo que juegue con Quemadura, Congelación o Veneno entra a la vez a su Starter Pack (`starter`) y a su sobre (`sobres`); estos grupos siguen creciendo.
  - ⚔️ **Legendary Warriors** (`warriors`): héroes y guerreros legendarios (14): Goku, Vegeta, Naruto, He-Man, Minato, Spider-Man, Gohan, Trunks, Hashirama, Capitán América, Jon Snow, Superman, Satoru Gojō, Broly. Todos los campeones tienen sobre temático; Unbreakable ya no lleva campeones propios.
- **Apertura** (`abrirSobre(id)`, servidor `_sortear_sobre` en docs/sql/032): 3 campeones sin repetir, **todos de su tema** (quien busca a un campeón va a su sobre). **Unbreakable Force**: 3 entre **todos** los campeones (más variado; conviene que sea más barato). La tienda muestra «Solo sus N campeones» / «Campeones de todos los sobres».
- **Starter Pack** (`abrirStarter(id)` en `js/datos/starters.js`): 3 al azar de sus exclusivos + 2 al azar entre los elegibles, sin repetir.
- **Probabilidad de salida según la fuerza** (`docs/sql/003_probabilidades.sql`): cada campeón tiene un **nivel** invisible para el jugador que pesa en **todos** los sorteos (tema y relleno de sobres, Unbreakable Force y los campeones del Starter Pack). Se asigna según su % de victorias en la simulación:
  - Normal (peso 1): menos de 60% · Baja (0.75): 60–69% · Muy baja (0.5): 70–79% · Mínima (0.25): 80% o más.
  - Peso 0.5 = sale la mitad de veces que uno Normal en el mismo sorteo. Sin repetir dentro del mismo sobre (sorteo con pesos Efraimidis–Spirakis).
  - **Solo su sobre:** el campeón no sale de **relleno** en sobres temáticos ajenos (sí en el suyo, en Unbreakable Force y en el Portal).
  - El Portal no cambia: cualquier campeón cuesta 1 Runa.
  - Se cambian desde el panel de Administrador. Inicial (2026-10-07): Thor Muy baja, Doctor Doom Baja, Lich King Normal + Solo su sobre.
  - Las funciones locales `abrirSobre`/`abrirStarter` (pruebas) no usan pesos; la apertura real la hace el servidor.
- **Activar/desactivar sobres y precio:** en el servidor (`sobres_config`), con las casillas del panel de administrador. El `activo` del archivo ya no manda.

## 19. Cuenta: Starter Pack, Tienda, Colección y Portal

Solo con sesión iniciada. Todo cambio lo valida el **servidor** (funciones de `docs/sql/002_coleccion.sql`); la pantalla solo muestra y pide.

- **Starter Pack** (`js/ui/coleccion.js`): si la cuenta aún no eligió, al entrar al menú aparece *Elige tu Starter Pack* con los 3 packs. **Solo se muestra la imagen y el nombre** de cada sobre (sin tema, contenido ni cantidad): el jugador elige por el arte. Se elige **una sola vez**. Se puede cerrar ("más tarde"); Tienda y Colección lo vuelven a mostrar hasta elegir.
- **Botones del menú:** 🛒 Tienda y 📚 Colección (solo con sesión). Abren la misma ventana con 3 pestañas. Arriba siempre: 🪙 oro, 🔮 runas, 🧩 fragmentos de runa x/50 (con barra) y 💠 otros fragmentos.
- **Tienda:** los sobres activos (y dentro de sus fechas `desde`/`hasta`): solo imagen (o ícono), nombre y precio; sin tema ni contenido. Sin oro suficiente, el botón queda gris.
- **Colección:** los campeones (los que no tienes en gris). Cada carta: estrellas y copias (×N). Al tocar uno:
  - ⭐ **Ascender:** la estrella N cuesta N copias (1★–5★). Después siguen las **5 estrellas moradas** (estrellas 6–10 en `coleccion.estrellas`): cuestan 10/15/20/25/30 copias + 300/500/750/1000/1500 de **Polvo Estelar**. Se siguen viendo 5 estrellas; las primeras se pintan de morado.
  - Bono (`bonoEstrellas` en `js/motor/reglas.js`): **solo HP, Daño y Velocidad** del campeón. Cada estrella normal +3%, cada morada +5% (máx. +40%). Las demás estadísticas solo salen de reliquias, líderes, pasivas y movimientos.
  - 💎 **Espacios de reliquias:** el 1.º, 2.º y 3.º cuestan 1 / 3 / 5 copias **o** 100,000 / 500,000 / 1,000,000 de oro.
  - 🧩 **Desfragmentar:** cada copia = 1 o 2 fragmentos de Runa de Invocación (desde docs/sql/031 ya no da otros fragmentos). Pide confirmación.
- **Portal:** *Combinar* 50 fragmentos = 1 Runa (antes 20; `docs/sql/023_runa_50_fragmentos.sql`). Elegir cualquier campeón y gastar 1 Runa para invocarlo (si ya lo tenía, suma copia).
- **Animación de apertura** (`js/ui/apertura.js`, la misma para sobres, Starter Pack y Portal): el sobre flota y brilla → al tocarlo (o a los 5 s) tiembla cada vez más → estalla en un destello con chispas → las cartas salen boca abajo → se voltean **una por una** con rayos de luz del color del campeón y la etiqueta **¡NUEVO!** o **+1 copia**. Tocar acelera la revelación. Botón *Continuar* al final.
- **Panel de administrador** (en 👤 Tu cuenta, solo rol admin): casilla de activo y precio de cada sobre (*Guardar sobres*) y *Dar oro* a un jugador por su nombre.
- **Al agregar un campeón nuevo:** declarar `starter` y `sobres` en su ficha, correr `node herramientas/generar_catalogo.mjs` (desde `prototipo`) y ejecutar `docs/sql/catalogo.sql` en Supabase. Sin ese paso el servidor no lo puede dar en sobres.

## 20. Modo Campaña: el Portal (Área 1) y el Abismo (Área 2)

- **Área 2 · El Abismo (2026-10-21, `docs/sql/012_campana_abismo.sql`):** 20 etapas con las combinaciones más peligrosas del roster (equipos fijos por `preferidos`: Infierno, Veneno Letal, Invierno Eterno, Titanes, Hokages…). Cada dificultad del Abismo se abre al completar la etapa 20 del Portal en esa dificultad. Mismas reglas (estrellas, cofres, Fragmentos por 3★); oro, fragmentos, vales y runas **×2**. Pestañas de área en la pantalla de Campaña.
- **Orden (2026-10-21):** las etapas de las dos áreas van de la más fácil a la más difícil según su fuerza simulada (Exploradores fijo en la 1). Servants del Grial salió del Portal (le faltan campeones) y entró **Pacto de Sangre** (Carnage, Kratos, Venom, Milo, Sasuke). Curva Normal: Portal ~95% → ~40%, Abismo ~85% → ~30%.

Solo con sesión iniciada. El progreso y los premios los valida y paga el **servidor** (`docs/sql/004_campana.sql`: `campana_completar` y `abrir_sobre_vale`). Datos en `js/datos/campana.js`, pantalla en `js/ui/campana.js`.

- **20 etapas**: mini-jefe en la 10 (💀) y jefe final en la 20 (👑). Se desbloquean en orden. Las etapas futuras se ven como **???** (tema y equipo ocultos) hasta llegar a ellas; al revelarse se animan (lo ya visto se guarda en este dispositivo).
- **Dificultades** (`DIFICULTADES`): Normal ×1.0 (rival sin reliquias ni habilidad de líder) · Difícil ×1.5 (con reliquias) · Brutal ×2.2 (reliquias, habilidad de líder y +10% Velocidad). Difícil se abre al ganar la etapa 20 en Normal; Brutal, al ganarla en Difícil. Premios ×1 / ×2 / ×3.
- **Equipos por tema, no fijos** (`TEMAS` + `equipoDeTema`): cada ficha declara `franquicia` y `grupos`. Una etapa es un tema (franquicia o grupo): toma sus `preferidos`, luego los campeones del tema y, solo si faltan, el `relleno`; el `lider` va primero. **Un campeón nuevo entra solo** a las etapas de su tema. Al agregarlo: volver a simular la campaña y ajustar el `poder` de las etapas.
- **Poder de la etapa** (`etapas[].poder`): multiplica HP y Daño del rival (motor: `crearCombate({ rival: { poder, spdPct, sinReliquias, sinLider, jefe } })`, capa `campana` de las estadísticas permanentes). Calibrado con simulación: ~95% de victorias en la etapa 1 → ~40% en la 20 (Normal, equipo al azar de referencia).
- **Jefes:** el rival en la posición 1 recibe +50% HP, barra grande arriba e intro (*MINI-JEFE / JEFE FINAL*). Al bajar del 50% de vida entra en **FURIA** una vez: +25% Daño y +15% Velocidad (evento `jefeFuria`).
- **Estrellas:** ★ ganar · ★ sin aliados caídos · ★ en 8 rondas o menos. Se guarda la mejor. **Cofres** por dificultad a las 20 / 40 / 60 estrellas: 10,000 oro · 5 fragmentos de Runa · (Normal 1 vale, Difícil 1 Runa, Brutal 4 Runas), todo × el premio de la dificultad salvo el cofre de 60.
- **Premios por victoria:** 1.ª vez 5,000 oro; repetir 1,000 oro (× dificultad). Mini-jefe (1.ª vez): 5 fragmentos de Runa × dificultad. Jefe final (1.ª vez): Normal 1 vale · Difícil 1 vale + 1 Runa · Brutal 2 vales + 2 Runas. Entre repeticiones cobradas el servidor exige **5 s** (antes 90 s; `docs/sql/018_campana_repeticion_5s.sql`).
- **Vale de sobre** 🎟️: abre cualquier sobre de la Tienda sin pagar oro (botón *Usar vale*).
- **Batalla:** 🤖 **Auto** (la IA juega por ti; se puede encender o apagar en cualquier turno) y **×2** de velocidad; ambos se recuerdan en el dispositivo. **Repetir ×5 / ×10** (etapas ya ganadas): juega en Auto ×2 una tras otra con 5 s entre batallas; se detiene al perder o con *⏹ Detener*.
- **Resultados:** estrellas animadas, condiciones cumplidas, avisos (cofre abierto, etapa perfecta, nueva etapa, dificultad desbloqueada) y botones *Siguiente etapa / Repetir / Cambiar equipo / Portal*.
- **Construcción del equipo:** el rival es fijo y solo se eligen campeones propios (mínimo 5).

## 21. Reliquias: catálogo, sorteo, sobre e inventario

Datos en `js/datos/reliquias.js`; servidor en `docs/sql/005_reliquias.sql` (+ `docs/sql/catalogo.sql`, generado). Diseño acordado el 2026-10-16.

- **Rareza fija por nombre** (Común · Rara · Especial · Épica · Legendaria). **Tiradas porcentuales:** Común 0 · Rara 1 · Especial 2 · Épica 3 · Legendaria 3 + pasiva propia. Siempre hay **1 estadística plana**.
- **Tipos (`TIPOS`, 22):** cada tipo define su categoría (Arma, Equipación, Accesorio), su plana (Anillo y Collar sortean Daño o HP) y sus porcentuales permitidas. Daño DoT puede salir también en Equipación (Capa, Corona).
- **Rangos (`RANGOS`):** mínimo y máximo por rareza de cada estadística, en pasos enteros (porcentuales en puntos: 8 = 8%). Plana: Daño 3–5 / 6–10 / 11–16 / 17–24 / 25–35 · HP 30–50 / 60–100 / 110–160 / 170–240 / 250–350 · Velocidad 2–4 / 5–8 / 9–12 / 13–17 / 18–24 (Común → Legendaria). Las porcentuales, de Rara a Legendaria, en la tabla del archivo.
- **Sorteo:** cuando una reliquia **entra a la cuenta** (sobre, recompensa, receta…), el **servidor** sortea su plana y cada tirada (estadística al azar de las permitidas, **máximo 2 tiradas en la misma**; si se repite, se juntan en una línea). Dos copias del mismo nombre pueden ser distintas.
- **Calidad:** promedio de qué tan cerca del máximo quedó cada línea (0–100%). ⭐ en cada tirada que salió al máximo. Se ve al pasar el cursor por la rareza («Calidad 91%») y en las miniaturas del inventario.
- **Sobre «Relics of Power»** (Tienda, 50,000 de oro, 3 reliquias): Común 70% · Rara 20% · Especial 9% · Épica 0.99% · Legendaria 0.01% (por cada espacio sorteado; los garantizados no se sortean). **Garantías por calendario** según el número total de sobres abiertos (nunca se reinician): cada 2 → 1 Rara, cada 6 → 1 Especial, cada 50 → 1 Épica. Cada garantía ocupa un espacio; si coinciden, salen todas. La tienda muestra cuánto falta para cada una.
- **Inventario** (Colección → pestaña 🗡️ Reliquias): filtros por categoría y rareza; orden por rareza y calidad; al tocar una se ve su carta y dónde está equipada.
- **Equipar** (ficha del campeón en Colección → «Reliquias equipadas»): 6 espacios (Arma 1, Equipación 1, Accesorio 1 libres; Arma 2, Equipación 2, Accesorio 2 se abren **en el orden que elija el jugador** con 1/3/5 copias o 100,000/500,000/1,000,000 de oro). Reglas (las valida el servidor): estrellas del campeón (Común 0★ · Rara 1★ · Especial 2★ · Épica 3★ · Legendaria 4★); el Arco solo va en Arma 1 y convierte Arma 2 en **Equipación 3**; nunca dos Escudos; Equipación: una de cada tipo; armas y accesorios se pueden repetir. Equipar en un espacio ocupado devuelve la anterior al inventario; una reliquia equipada en otro campeón se le quita.
- **Equipo de ejemplo de las fichas** (`espacios(...)` con ids del catálogo y sus valores de `legado`): lo usan los **rivales de la IA**, las simulaciones y el juego **sin sesión**.
- **Tu cuenta pelea contigo (2026-10-18, `js/servicios/cuentaBatalla.js`):** con sesión iniciada, al empezar cualquier batalla (partida rápida, campaña y modos futuros) tu equipo usa lo de tu cuenta: las **estrellas** de cada campeón (por estrella +3% HP, Daño y Velocidad y +1 punto a cada estadística en %; `BONO_ESTRELLA` en reglas.js, capa «Estrellas» del desglose) y las **reliquias equipadas** en Colección (`espaciosDeCuenta`: los espacios extra cerrados salen con 🔒; con Arco, Arma 2 es Equipación 3). Un campeón sin reliquias equipadas pelea sin reliquias; uno que no tienes, con 0★. La campaña se recalibra antes de la beta.
- **Pasivas de reliquia (pieza universal, `motor` en la ficha):** las Legendarias pueden llevar, además del texto `passive`, un objeto `motor` que el motor ejecuta para el portador mientras la reliquia esté equipada (`pasivasDeReliquia` en `combate.js`). Piezas disponibles:
  - `critDmgAoe`: suma ese Daño Crítico (1 = +100%) solo en los golpes de movimientos **a todos los enemigos** (AOE). No aplica a invocaciones.
  - `contador: { efecto, al: ['aoe', 'multigolpe'], max, bono }`: +1 por **movimiento** ejecutado de ese tipo (no por golpe; AOE = a todos los enemigos, multigolpe = 2+ golpes), hasta `max`; cada carga da `bono` (p. ej. `{ dmg: 10 }` = +10 de Daño plano). Es un contador visible (marca), no un buff: dura toda la batalla y no se disipa ni se limpia. Su bono cuenta en la capa de reliquias del panel.
  - `cooldownPct`: multiplica el cooldown de sus movimientos (redondeo hacia arriba: con 0.5 → 2→1, 3→2, 4→2, 5→3), incluida la espera inicial del Over (empieza disponible una ronda antes) y los efectos que reinician un cooldown.
  - `revivir: { hp }`: si el portador cae, revive **al final de la ronda siguiente** a la de su muerte con ese % de HP máx. (limpio, como cualquier revivir del motor). Una vez por batalla. Si otro efecto (pasiva, movimiento de un aliado) lo revive antes, el anillo no se gasta y la cuenta empieza de nuevo en su siguiente muerte. Si todo su equipo cae antes, la batalla termina normal.
  - **Anillo del Tiempo** (Anillo Legendario): `cooldownPct: .6` + `revivir: { hp: .5 }` (balance de la beta: antes .5 y 100%).
  - `inmuneA: [ids]`: esos efectos no se le pueden aplicar (aviso «Inmune a X»), incluidas sus versiones Mega.
  - `recuperaGolpes: X`: al final de cada ronda se **cura** X veces el HP que perdió **por golpes** en esa ronda (no cuenta DoT, Bombas ni lo absorbido por su Escudo). Es curación: la bloquean Plaga/Peste Negra y Quemadura Solar la vuelve daño. Tope: su HP máx. Si murió en la ronda, nada.
  - **Escudo Hyliano** (Escudo Legendario): `inmuneA: ['stun', 'freeze', 'possess', 'confuse']` + `recuperaGolpes: .6` (antes 1.2).
  - `bono: { stat: v }`: bono fijo de estadística mientras esté equipada (se suma como las tiradas: `hpPct: .5` = +50% HP máx.).
  - `crece: { stat, valor, max }`: al final de cada ronda, si está vivo, suma `valor` a esa estadística hasta `max` (solo la parte que crece). Muerto no crece; si revive conserva lo acumulado. Con `hpPct` también gana la vida que sube su máximo. Sin contador visible.
  - **Armadura de Mithril** (Pechera Legendaria): `bono: { hpPct: .5 }` + `crece: { stat: 'hpPct', valor: .05, max: .5 }` (hasta +100% HP máx. en total).
  - `convertir: { hp, rondas, maxBatalla }`: si un **ataque** del portador elimina enemigos (y queda algún enemigo vivo), revive a uno de los eliminados al azar **en su equipo** con ese % de HP, sin habilidad de líder ni efectos, durante `rondas` rondas (hasta el final de la ronda actual + N). Una vez por ronda y hasta `maxBatalla`. Marca **Esclavo de la Runa**. Al terminar vuelve a su bando muerto y ya no puede revivir por nada; si cae antes, igual. Mientras está convertido no cuenta como vivo de su bando original.
  - `multiGolpe: [[prob, mult], ...]`: en cada golpe del portador, una sola tirada excluyente (el multiplicador mayor se revisa primero); multiplica el daño final y se combina con el crítico. Aviso «¡Daño ×N!».
  - **Frostmourne** (Espada Legendaria): `convertir: { hp: .3, rondas: 2, maxBatalla: 2 }` + `multiGolpe: [[.05, 3], [.25, 2]]` (5% ×3, 25% ×2; antes 50% de HP, 15% ×3 y 50% ×2).
  - **Shadowmourne** (Hacha Legendaria): `critDmgAoe: 1` + contador Almas de Shadowmourne (AOE o multigolpe, máx. 20, +15 de Daño cada una).
  - **Balance de las Legendarias (2026-10-21):** simulado con todo el roster con 6 Épicas y 5★; un equipo con UNA Legendaria gana contra uno sin ella: Escudo Hyliano ~63%, Frostmourne ~63%, Mithril ~61%, Anillo del Tiempo ~60%, Shadowmourne ~55% (antes hasta 70%).
- **Lotes por contenido (`lote` en la ficha, `LOTES`):** cada Horda tiene su lote de reliquias y sus Comunes, Raras, Especiales y Épicas **solo caen como recompensa en esa Horda**, para que el jugador decida dónde farmear. Las 100 primeras son del lote **Horda de Orcos** (`orcos`, valor por defecto). Próximos lotes: Horda de Elfos Oscuros y Horda de Demonios, con reliquias exclusivas. Las Legendarias de cada lote se consiguen por receta. El sobre **Relics of Power** de la tienda incluye reliquias de **cualquier** lote; más adelante habrá sobres promocionales o de evento con contenidos específicos.
- **Agregar una reliquia nueva:** (1) ficha en `RELIQUIAS` (nombre, rareza, tipo; en Legendarias su `passive`; `soloReceta` si solo se craftea); un tipo nuevo se agrega antes a `TIPOS`. (2) Imagen con Leonardo.ai en `assets/originales/reliquias/` y `python herramientas/marcos_reliquias.py`. (3) `node herramientas/generar_catalogo.mjs` y ejecutar `docs/sql/catalogo.sql` en Supabase.


## 22. Modo Horda (2026-10-18)
- **Oleadas sin tope de 5 vs 5** (`js/datos/horda/horda.js`). Tu equipo conserva HP, muertos, efectos y cooldowns entre oleadas; el motor cambia de oleada con `siguienteOleada(equipoRival, opciones)` (la ronda en curso termina y el límite de rondas cuenta por oleada).
- **Fuerza:** las fichas de los enemigos × `BASE` (0.40) en la oleada 1 y +5% compuesto por oleada (`poderOleada`). Calibrado: equipos al azar llegan a la oleada 10 ~94%, a la 20 ~12% y a la 30 ~3%.
- **Horda de Orcos** (`js/datos/horda/orcos.js`, imágenes en `assets/horda/`): oleadas 1–4 Orco, Arquero y Escudero; desde la 6 Chamán, Domador de Lobos (invoca al Lobo de Guerra), Brujo y Portaestandarte; desde la 11 Asesino y Alto Orco. Se pueden repetir; Chamán, Brujo, Domador y Portaestandarte máx. 2 iguales por oleada. Mini-jefes cada 5 (General Galek 5, 25, 45…; General Torl-khan 15, 35, 55…) y jefes cada 10 (Gul'dan 10, 30, 50… — revive a 1 orco con su Especial; Kargalgan 20, 40, 60…, el más fuerte), siempre con 4 orcos de escolta (el jefe trae al menos un Chamán). Furia de jefes en `FURIA`. Los orcos no llevan reliquias ni se coleccionan.
- **Recompensas por oleada** (todas las Hordas, cada una con su lote): Oro 480 + 72 × (oleada − 1) (×3 mini-jefe, ×5 jefe; 2026-11-01 −40% en `docs/sql/021_horda_menos_oro.sql` y 2026-11-19 −20% en `docs/sql/047_horda_menos_oro.sql`); 30% de una reliquia del lote, con rareza según el tramo de la oleada (`TRAMOS_RAREZA`: 1–9 Común 95/Rara 5 · 10–19 75/22/Especial 3 · 20–29 50/38/11.5/Épica 0.5 · 30–39 30/45/23/2 · 40+ 20/45/32/3; la Épica nunca pasa de 3%); 2% de 1–3 fragmentos de Runa. Retirarse o caer: te llevas todo el botín. Entrar cuesta 1 **Runa de Portal**.
- Pieza nueva del motor: gatillo de pasiva `alMorirAliado` (Almas Atadas de Gul'dan); `reanimar` sin `marca` solo revive.
- **Pantalla** (`js/ui/horda.js`, menú → Hordas): Runas de Portal, récord, reglas y tabla de rarezas. «Abrir portal» → elegir 5 campeones propios (rival de la oleada 1 visible) → el servidor descuenta la Runa (`horda_entrar`). Entre oleadas aparece el botín de la oleada (cobrado por `horda_oleada`; el servidor pide 10 s entre oleadas y el juego reintenta), el total y aviso de mini-jefe/jefe, con **Siguiente oleada** o **Retirarse**. Al caer o retirarse: resultados con todo el botín y el récord (`horda_terminar`). Salir a mitad cierra la partida (te llevas lo cobrado).
- **Servidor:** `docs/sql/006_horda.sql` (Runas de Portal en inventario con 3 de regalo, partidas, recompensas, tienda de Runas con precio diario 10,000/20,000/40,000 hora de México, Polvo Arcano, candado, descomponer, mejorar, fusión y Runas de Portal en la Campaña: 1 la primera vez con 3★ y 15% al repetir — **quitado en 016**: ahora las primeras 3★ dan 5 Fragmentos, ×2 en el Abismo). El catálogo de reliquias guarda su `lote`.

- **Extras (2026-10-21, `docs/sql/011_horda_extras.sql`):**
  - **Trofeos de Orco** 🏅: 1 por oleada superada (×3 mini-jefe, ×5 jefe).
  - **Tienda de la Horda** (en la pantalla de la Horda): eliges exactamente la reliquia del lote de Orcos que quieres (no Legendarias): Común 15 · Rara 60 · Especial 300 · Épica 1,500 Trofeos, **máximo 1 Épica por semana** (se renueva el lunes, hora de México; `docs/sql/015_tienda_horda_precios.sql`). Un jugador avanzado (oleada 30, ~48 Trofeos por partida) consigue como mucho 1 Épica por semana.
- **Entre oleadas:** el botín se cobra solo y a los **5 s** arranca sola la siguiente oleada (cuenta regresiva en el botón). «⏸ Esperar» detiene la cuenta; «Retirarse» termina la partida.
- **Runa de Portal:** siempre se muestra con su imagen (`ICONO_RUNA_PORTAL` en `js/datos/recompensas.js`), nunca con el emoji 🌀 (el 🌀 queda para el área del Portal y la Confusión).
  - **Primera vez** (una vez por cuenta y Horda, `horda_hitos`): oleada 10 → 8,000 oro + 1 vale + 25 Trofeos · oleada 20 → 16,000 oro + 2 vales + 75 Trofeos · oleada 30 → 1 Épica al azar del lote + 32,000 oro + 150 Trofeos.

## 23. Polvo Arcano, mejorar y fusión (Colección → Reliquias)
- **Descomponer** (modo 🧪): toca reliquias o «Todas las Comunes/Raras» → Polvo Arcano (Común 1 · Rara 5 · Especial 20 · Épica 100). No se descomponen Legendarias, equipadas ni con candado.
- **Candado** (ficha de la reliquia): protege de descomponer y fusionar.
- **Mejorar valores** (ficha de la reliquia): vuelve a sortear una línea (plana o porcentual; las de 2–3 tiradas juntas) por Común 2 · Rara 8 · Especial 25 · Épica 80 · Legendaria 200 de Polvo. El nuevo valor reemplaza al anterior.
- **Fusionar** (modo ⚗️): 10 de la misma rareza → 1 al azar de la siguiente (cualquier lote), por 1,000 / 5,000 / 20,000 de oro (Común / Rara / Especial). Las Épicas no se fusionan.

## 24. Forja de los Dioses (Colección → Forja de los Dioses, 2026-11-03)
- **Recetas únicas:** ya no hay recetas fijas ni visibles para todos. Cada receta es una fila de `recetas_jugador` ligada a la cuenta que la ganó (`docs/sql/025_forja_dioses.sql`), con **5 Épicas sorteadas** al obtenerla (se pueden repetir, siempre del lote de la Legendaria). Se **gasta al forjar**; puedes tener varias de la misma Legendaria. Sin recetas, la pestaña no muestra ninguna Legendaria.
- **Forjar (`forjar_legendaria`):** 1,000,000 de oro + las 5 Épicas, cada una con **80% de calidad o más**. Las equipadas cuentan y se quitan solas (con `desequipar_reliquia`, así un Arco devuelve su Equipación 3); las que tienen candado, no. La Hazaña de la oleada 30 ya no se pide.
- **Quién suelta qué (`JEFE_DE_LEGENDARIA` en `js/datos/recetas.js`):** Lich King → Frostmourne · Bolvar Fordragon → Shadowmourne · Zamasu → Anillo del Tiempo · Balrog → Armadura de Mithril · Ganon → Escudo Hyliano. Las recompensas del jefe deben llamar a `_dar_receta(jugador, legendaria, origen)`. El administrador puede dar recetas desde su panel (`admin_dar_receta`).
- **Probabilidad acordada para el jefe (aún sin jefe de clan):** Fácil 1.5% · Normal 3% · Difícil 4.5% · Brutal 6% · Pesadilla 7.5%, tirada individual por cada jugador que lo atacó; se duplica si el jefe fue derribado.

## 25. Arena (Fase 1, 2026-10-18)
- **Equipos:** Ataque y Defensa de 5 campeones propios; un campeón no puede estar en ambos. Se desbloquea con 10 campeones. Pelean con sus estrellas y reliquias (la Defensa rival llega del servidor con las suyas: `cuentaDesdeServidor`).
- **Buscar rival:** cuenta regresiva de 10 s y luego una Defensa de otro jugador de puntos parecidos (±150, ampliando), jugada por la IA; si no hay nadie, Defensa de práctica (bot, mitad de puntos). Fase 2: combate en vivo si otro jugador busca al mismo tiempo.
- **Puntos (Elo, K 32):** ganar 15–30, perder 10–25. 5 ataques diarios a puntos completos; extra al 25% (tope +60/día) y 10% del oro. Defensa exitosa +10 (diario) / +3 (extra), **sin tope diario** (desde 016); defensa vencida pierde la mitad (diario) o el 25% (extra) de lo que ganó el atacante. Límite de rondas: gana la Defensa.
- **Intercambiar equipos** (`docs/sql/017_arena_intercambiar.sql`, `arena_intercambiar_equipos`): botón «⇅ Intercambiar Ataque y Defensa» en la pestaña Arena (solo con los dos equipos completos); cambia ambos en un solo paso. Los combates ya iniciados contra tu Defensa conservan su copia del equipo.
- **Ligas:** Bronce 0 · Plata 400 · Oro 800 · Platino 1,200 · Diamante 1,600 · Campeones 2,000 · Master 2,400 · Leyenda (top 100 con más de 2,800). `js/datos/arena.js`.
- **Recompensas:** oro por victoria por liga; semanal por liga (Runas de Portal, oro, fragmentos, vales desde Diamante); fin de temporada (4 semanas desde el lunes 2026-10-19, todos vuelven a 0): oro por liga final (50,000 → 2,000,000). Se cobran al entrar a la Arena (avisos).
- **Pantallas** (`js/ui/arena.js`): Arena, Mi liga, Ranking global (top 100 + tu puesto), Defensas (historial), Recompensas. Servidor: `docs/sql/008_arena.sql`.
- **Fase 2, en vivo (2026-10-18):** durante la cuenta regresiva de 10 s el juego pregunta cada segundo al servidor (`arena_vivo_buscar`, cola con versión del juego y ±400 puntos). Si otro jugador busca a la vez, juegan **en vivo Ataque contra Ataque**: las dos pantallas corren la misma batalla (misma semilla; el segundo jugador con `crearCombate({ invertido: true })`, que crea primero al rival para que el orden sea idéntico; verificado en 300 partidas) y solo viajan las decisiones (`js/servicios/arenaVivo.js`, Supabase Realtime: turno numerado + latido cada 4 s). 25 s por turno (si no eliges, juega la IA); si el rival no da señales 60 s, ganas por abandono; salir a mitad = rendirse. Cada jugador reporta el ganador (`arena_vivo_resultado`): si coinciden se pagan puntos y oro (cada uno gasta un ataque diario si le quedan); si no coinciden, se anula; si el otro no reporta, se acepta el tuyo a los 60 s. Servidor: `docs/sql/009_arena_vivo.sql`.
- **Fase 3 (2026-10-18, `docs/sql/010_arena_f3.sql`):**
  - **Venganza:** en Defensas, junto a cada ataque que venció tu Defensa (una vez por derrota, dentro de 7 días); cuenta como ataque normal.
  - **Títulos del top 3** de cada temporada (🥇 Campeón · 🥈 Subcampeón · 🥉 Tercer lugar + número de temporada): en tu Arena y con marco de color en el ranking. El puesto al cerrar semana o temporada cuenta también a quienes ya la cerraron (`_arena_puesto_temp`).
  - **Foto de los equipos** al empezar cada combate (`equipo_atk`, `equipo_def`) y la **Defensa de práctica la elige el servidor**.
  - **Verificación:** contra una Defensa, la IA juega con azar de semilla (`semillaIA`) y el juego envía todas las decisiones. Con `arena_config.verificar = true`, el resultado queda pendiente y la Edge Function `verificar-arena` (`docs/supabase/verificar-arena.ts`, importa el motor desde GitHub Pages) repite la batalla con `js/motor/verificar.js`: si el resultado o las decisiones de la Defensa no cuadran, cuenta como derrota. Si la batalla se jugó con otra versión del juego, se acepta. Probado: 60/60 batallas legítimas aceptadas y 60/60 resultados falsos detectados. La lógica pura para armar equipos y la versión viven en `js/datos/cuenta.js`.
- **Práctica: Ataque vs Defensa** (botón en la Arena, con los dos equipos completos): tu Ataque contra tu propia Defensa, los dos con tus estrellas y reliquias; la Defensa la juega la IA, como cuando te atacan. Es una partida local: no da puntos, oro, recompensas ni cuenta para misiones. Botones al terminar: Revancha y Arena.

## Pieza de pasiva: potenciar Bombas (2026-10-25)
- `potenciaBombas: { factor }` (p. ej. El Pingüino, ×1.5): cuando el portador golpea a un enemigo, cada Bomba que ese enemigo **ya tenía antes de que empezara el ataque** multiplica su daño por `factor`. Una vez por Bomba en cada ataque (un movimiento de varios golpes no la multiplica varias veces). Las Bombas que pone el mismo ataque no se potencian. Combinado con `detonar`, el Over del Pingüino primero potencia y luego hace explotar.
- **Movimiento** `potenciaBombas: { factor }` (p. ej. Sinfonía Estridente de Tengen, ×2): todas las Bombas que estallen **mientras se ejecuta ese movimiento** (por `detonar`, por una pasiva al golpear o al morir el portador) hacen ×factor de daño, también su salpicadura.
- **Acción `efecto` con `alAcertar: acción`**: ejecuta esa acción una vez por cada efecto que de verdad quedó puesto (falla por Puntería, resistencia o máximo de Bombas = no cuenta). P. ej. Tengen: +5% Armadura permanente por cada Bomba colocada (`bonoPermanente` con tope).
- **Acción `efecto` con `alFallar: acción`**: se ejecuta sobre ese objetivo si el efecto **no** quedó puesto (falló la probabilidad, lo resistió o es inmune); con `mega: true`, si no quedó en Mega. P. ej. Shinra Tensei de Pain: quien no queda en Mega Aturdimiento provoca 30% de su HP máx. repartido entre sus aliados.
- **`megaProb` + `alAcertarMega`** (en una acción `efecto` de Aturdimiento/Posesión): si el efecto entra, con `megaProb` pasa a su versión Mega sin otra tirada; en ese caso se ejecuta `alAcertarMega` en lugar de `alAcertar` (p. ej. Ecuación de la Anti-Vida: +15% Daño/HP por Posesión, +40% por Mega).
- **Acción `danoHpMax { pct, sinArmadura }`**: daño por efecto = pct × HP máx. del objetivo (contra jefes y minijefes, su **HP de referencia**); no es crítico, no lo multiplican los bonos del golpe y lo absorben los Escudos. P. ej. Golpe Normal de Saitama (10%) y Golpe Serio (50%, ignora Armadura).
- **Acción `bonoRonda { stat, pct }`** (2026-11-16, Garou Cósmico): +stat hasta el final de **esta** ronda; se acumula con cada uso y se borra al iniciar la ronda siguiente (no es buff: no se disipa). P. ej. Copia de Técnicas: +150% Daño por cada Over enemigo.
- **Movimiento `bonoRival: X`**: +X de daño extra si el objetivo es su Rival 👑 (se multiplica con el bono de la Rivalidad). P. ej. Modo Monstruo Humano de Garou (+50%).
- **Turno extra ganado fuera de su turno** (p. ej. Garou al transformarse por un golpe enemigo): lo juega en cuanto termina el turno en curso (cola de turnos), igual que un turno regalado.
- **Condiciones** `objetivoHpMinAntes: X` (el objetivo tenía **más** de X de su HP antes del movimiento; el Jefe de Raid se mide sobre su barra) y `azar: X` (probabilidad simple, p. ej. 50% por golpe).
- **Acción `ganarHpMax { base, pct, curar }`**: +HP máx. en puntos fijos permanente (`base: 'hpMaxObjetivo'` = HP máx. de `ctx.objetivo`); con `curar`, se cura lo mismo. Los bonos `permanente.hp/dmg/spd` sin `Pct` son puntos fijos.
- **Contraataque y Asistir con duración**: además de permanentes, se pueden dar por rondas (p. ej. líder de Darkseid, con `finDeRonda`).
- **Líder** `escudoPorBomba: { pct, dur }` (Tengen, 25%, 2 rondas): cada vez que estalla una Bomba en un enemigo del líder, todos los aliados vivos ganan un Escudo de pct × HP máx. del líder (desde 2026-10-31; antes era un % del daño de la Bomba).
## Piezas de Yoda (2026-10-30)
- **Buff `anticipar`** (Anticipar, 🔮; también como pasiva con `efectosPermanentes: ['anticipar']`): cuando un **enemigo** gana un turno adicional, el portador juega un turno **antes** de que el enemigo lo tome. Es un turno especial (sin DoT, Regeneración ni control; no baja cooldowns) y no vuelve a activar Anticipar.
- **`turnoExtra` a otro** (a: objetivo ≠ quien lo da): es un **turno regalado** que el objetivo juega en cuanto termina el turno en curso (cola de turnos). Un aliado con control (Aturdido, etc.) no lo puede jugar. Dar un turno extra a uno mismo funciona igual que antes.
- **Pasiva `intocable: true`**: no recibe daño de ningún tipo (golpes, daño por efecto, DoT, Quemadura Solar, Bombas y su salpicadura, robo de vida) mientras viva algún aliado suyo; los debuffs sí le entran. Si cae el último de sus aliados, muere al instante. La IA no lo elige como objetivo de golpes si hay otro.
- **`marcar` con `permanente: true` y `bono`**: la marca dura toda la partida y da ese bono de estadísticas mientras la tenga (una por dueño: no se acumula). `bono.todoPct`: +X% a **todas** las estadísticas (HP, Daño, Velocidad y cada estadística en %). Si sube el HP máx., el HP actual sube lo mismo.
- **Acción `ordenarBasico { marca, factor?, texto? }`**: cada aliado (no él) con esa marca usa su Básico: a un enemigo al azar válido (respeta Provocación y Sigilo) o, si su Básico es de apoyo, a un aliado al azar. Con control o el Básico silenciado no actúa. `factor`: % de su daño normal (por defecto 100%).
- **`curar` con `porAliadoCon: marca`**: cura una vez por cada aliado con esa marca.
- **IA**: no usa un movimiento con `ordenarBasico` de área si hay menos de 2 aliados marcados; al marcar, elige a un aliado sin la marca; al regalar un turno, al aliado con más cooldowns por bajar.

## Marcas (migración 2026-10-21)
- Los estados exclusivos de un campeón son **marcas** (`tipo: 'marca'`): no se disipan, no se limpian y no cuentan como buff ni debuff. Se migraron los antiguos: Orgullo Sayajin (Vegeta), Oscuridad (Saga), Poder de Grayskull (He-Man), Poder Robado (Skeletor), Furia Dorada (Aldebarán) y Aguja Escarlata (Milo; antes era un debuff que se podía limpiar).

## Piezas nuevas de pasiva (2026-10-18)
- `alTransformarseAliado: acción | [acciones]` (campo de la pasiva): se ejecuta cuando OTRO aliado se transforma (`objetivo` = ese aliado). Trunks: +2 Esperanza y Furia + Celeridad al que se transforma.
- `auraDoT: pct`: mientras viva, los DoT que sufren sus enemigos hacen +pct de daño (se multiplica si hay varios). Trunks (+15%, Super Saiyajin +30%).
- Marcas de campeón: Ira (Broly, máx. 5), Potencial (Gohan, máx. 3), Esperanza (Trunks, máx. 5): contadores que transforman para siempre al llenarse (`transformarConCargas`).

## Piezas nuevas de pasiva y movimiento (2026-10-27, Escanor)
- `cargasAlRecibirDano { efecto, max }` (pasiva): **cualquier** daño que reciba (golpe, DoT, daño por efecto, Quemadura Solar…) le da 1 carga de ese contador, aunque tenga Control. A diferencia de `cargasAlRecibirGolpe`, que solo cuenta golpes enemigos.
- `bonoPorCarga { efecto, stat, pct }` (pasiva): cada carga ganada de ese contador suma `pct` permanente a `stat` (capa permanente). Con `hpPct` el HP actual sube lo mismo, y queda guardado cuánto HP ganó así (`bonoPorHpGanado`).
- `alMaxCargas { efecto, accion, texto }` (pasiva): la **primera** vez que el contador llega a su máximo ejecuta la acción (una o una lista). P. ej. Escanor: Provocación permanente.
- Acción `efecto` con `permanente: true`: aplica el efecto sin duración (se ve con ∞, no se disipa). Si ya lo tenía con duración, lo vuelve permanente.
- `curaAlRecibirDe { efecto, pct, siPropio, texto }` (pasiva): cuando un enemigo que tiene `efecto` le hace daño (golpe o daño por efecto; no DoT), se cura `pct` del daño recibido. Con `siPropio`, solo mientras él tenga ese otro efecto. Es curación normal (Peste la bloquea; con Quemadura Solar propia le hace daño). P. ej. Escanor: 50% contra enemigos con Quemadura Solar mientras tenga Provocación.
- Condición `propioCargasMin { efecto, min }`: el ejecutor tiene al menos `min` cargas de ese contador.
- Movimiento `bonoPorHpGanado { pct, si }`: suma al golpe `pct` × el HP máx. que ganó con `bonoPorCarga` (con `si`, solo si cumple esa condición). P. ej. Lanza Divina de Escanor: 25% con 12 marcas.
- Marca nueva: **The One ☀️** (contador de Escanor, máx. 12).
- `aura { tipo, efecto, desde, max }` (pasiva, **solo visual**, `ui/carta.js`): desde `desde` cargas de ese contador la carta empieza a arder (corona y brasas que crecen con cada carga); al llegar a `max` estalla (destello, ondas, temblor y sonido de transformación) y queda envuelta: corona que respira, rayos girando detrás y llamaradas que brotan de los bordes. Tipos en `AURAS` (por ahora `solar`; se agregan otros colores ahí). P. ej. Escanor: `solar`, The One, desde 6, máx. 12 (2026-10-30).

## Piezas nuevas (2026-10-27, Meliodas)
- **Líder** `copiarDebuffAliado { prob }`: cuando un **enemigo** le aplica un debuff a un aliado (incluido el líder), con `prob` el líder aplica una **copia exacta** (misma intensidad y duración, como Propagar) a un enemigo al azar, con su Tirada de Puntería. Las copias no se vuelven a copiar (evita cadenas entre dos líderes así). Meliodas: 30%.
- Gatillo de pasiva `alGolpeAliado`: un enemigo usa un movimiento de **un objetivo** que golpea contra el dueño o un aliado. Se ejecuta como reacción, después del movimiento; no con Control que quite turnos; un contraataque no provoca otro. `ctx.atacante` = el enemigo.
- Acción `usarMovimiento` con `categoria: 'disponible'`: usa uno de sus movimientos al azar entre los que no están en cooldown ni silenciados (y que convienen según `iaMinEnemigosCon`). Con `gastaCooldown: true`, ese movimiento entra en su cooldown como si lo hubiera usado.
- `bonoPorCuracionEnemiga { stat, pct, tope }` (pasiva): cada curación que recibe un **enemigo** (que cure algo, o que la Quemadura Solar convierta en daño) le suma `pct` permanente a `stat`, hasta `tope`. Meliodas: +1% de Daño, máx. +50%.
- Marca acumuladora (efecto con `acumulaDano: true`): suma todo el daño que recibe su portador. Acción `liberarAcumulado { marca, pct, sinArmadura, texto }`: libera ese daño (× `pct`, 100% por defecto) como **daño por efecto** sobre un enemigo al azar y pone una marca nueva en 0 (la primera vez solo pone la marca). Marca **Marca del Demonio 😈** (Meliodas, ignora Armadura, sin tope).
- Acción `curar` con `base: 'hpMaxGolpeado'`: la curación es un % del HP máx. del objetivo del golpe (no del curado). Con `a: 'todosEnemigos'` puede curar al equipo rival (Mil Cortes Divinos: 5% por golpe; con Quemadura Solar les hace daño).
- Movimiento `iaMinEnemigosCon { efecto, min }`: la IA (y `usarMovimiento` 'disponible') solo lo usa si al menos `min` enemigos vivos (o todos, si quedan menos) tienen ese efecto.

## Piezas nuevas (2026-10-28, Marik Ishtar)
- **Líder** `cooldownAlGolpear { prob, cantidad, categorias }`: cuando un aliado golpea a un enemigo con un movimiento de **un objetivo** o de **golpes al azar** (no de área ni invocaciones), con `prob` le suma `cantidad` turnos de cooldown a uno al azar de esos movimientos (Marik: Especial u Over, nunca el Básico). Una tirada por movimiento y enemigo. Acción `sumarCooldown { cantidad, categorias }`.
- **Líder** `efectoAlGolpear { id, prob, dur? }`: cada movimiento de campeón de un aliado (también de área; no invocaciones) tiene `prob` de aplicar ese debuff a cada enemigo que golpea, con la Tirada de Puntería del atacante. Una tirada por movimiento y enemigo. Padmé (Reina de Naboo): 10% de Confusión. Acción `sumarCooldown { todas: true }`: suma a **cada** movimiento de `categorias` en vez de a uno al azar (Voz de la República: Especial y Over).
- Acción `reducirStat { stat, valor, tope }`: baja una estadística del objetivo para el resto de la partida, acumulable hasta `tope` (p. ej. Slime: −5 Puntería, hasta −25).
- Acción `sacrificarInvocar { sacrificio, o, key }`: quita la invocación `sacrificio` (o, si no la tiene, `o` invocaciones) e invoca `key`. Movimiento `requiereInvocaciones { key, o, oActiva }`: solo se puede usar si tiene esa invocación, al menos `o`, o la invocación `oActiva` (Marik: también con Ra en el campo). Condiciones `propioInvocacion` y `propioSinInvocacion`: quien ejecuta tiene o no esa invocación activa. `iaMinEnemigosCon` con `siInvocacion`: la IA solo aplica ese mínimo con esa invocación activa (el panel muestra «🥚 Sin invocaciones para sacrificar»).
- `potenciarInvocaciones` con `conAparecer: true`: cada invocación repite también su efecto al aparecer antes de atacar (Ataque Directo de Marik).
- Golpe de invocación con `extenderSi: <efecto>`: +1 de duración si golpea a alguien con ese efecto (1 vez por acción). Invocación `protegida: true`: al invocar con 3 activas, nunca es la que sale.
- `danoRepartido` con `base: 'danoCausado'`: total = pct × todo el daño (HP + Escudo) que causó el movimiento (Explosión de Galaxias: 100%, en 10 paquetes al azar).
- `danoRepartido` con `base: 'hpMaxEnemigos'`: total = pct × suma del HP máx. de los enemigos (Lava Golem: 5%). Con `base: 'hpMaxObjetivo'`: pct × HP máx. del objetivo del contexto (jefes: su HP de referencia), p. ej. dentro de `alFallar` (Shinra Tensei: 30%).
- Acción `secuencia { acciones }`: ejecuta varias acciones en orden compartiendo el contexto (p. ej. `limpiar` y luego `curar porCada: 'limpiados'`).
- `limpiar` con `total: N`: limpia N debuffs **en total**, elegidos al azar entre todos los objetivos (no N a cada uno). P. ej. Conocer el Dolor de Pain: 3 del equipo al inicio de la ronda y se cura 10% por cada uno.
- Pasiva `transformarSi { hpMenor, invocacion, consumir, hp }`: al terminar la acción en curso, si su HP está en `hpMenor` o menos y tiene esa invocación activa, se transforma (permanente si no hay `turnos`). Con `consumir` la invocación desaparece; con `hp` renace con ese % de vida (Ra Modo Fénix: 100%).
- **Una forma puede traer su propio líder** (`lider` en la transformación): al transformarse lo reemplaza (Ra Modo Fénix: Dios Definitivo del Sol).
- **Líder** `curaPorQuemaduraSolar`: el daño que la Quemadura Solar le hace a un enemigo se reparte como curación entre los aliados vivos del líder (sin cadenas entre dos líderes así).
- `inmuneA: ['debuff']`: inmune a todos los debuffs. `acumulaCriticoContra` con `efecto: 'debuff'` (cualquier debuff) y `stats: ['critDmg']` (solo esa estadística).
- Pasiva `alDanoDoT` + `curar` con `base: 'dano'`: cura (o, con Quemadura Solar, daña) por el daño que activó la pasiva. Ra Modo Fénix: cada Quemadura sobre un enemigo con Quemadura Solar le hace el doble.
- `reducirHpMax` con `porDebuffs: true`: el % se multiplica por los tipos de debuff que el objetivo tenía antes del movimiento (Cañón de las Llamas del Sol: 3% cada uno, máx. −30%).

## Piezas de Luke Skywalker (2026-11-10)
- **Buffs nuevos (genéricos):** 🪨 **Fortaleza** (+20% Armadura, `BUFFS.fortaleza`), 🌀 **Esquivar** (50% de esquivar **cada golpe** enemigo: ni daño ni efectos de ese golpe, `BUFFS.esquivar`) y 🎯 **Mega Provocación** (`megaTaunt`: los movimientos de área enemigos solo alcanzan a quien la tiene; sus aliados no reciben esos golpes ni efectos).
- **Pasiva `multiplicaBloqueo: N`**: multiplica su Bloqueo total (base, reliquias, buffs), nunca por encima del tope (50%).
- **Pasiva gatillo `alBloquear`** (con `prob`): cada vez que bloquea un movimiento enemigo.
- **Pasiva `formas { id: { nombre, icono, desc, acciones } }` + `formaAuto { herido, ataque, normal }`**: al inicio de su turno normal (no en turnos extra) el juego espera también una forma (`esperando.formas`); el jugador la elige en una ventana y viaja con la decisión (`actuar({ categoria, objetivo, forma })`; en Raid/Arena se guarda como `f`, en la Horda como 3er elemento). Sin forma (IA, auto, repeticiones viejas) se elige sola sin azar: HP < 60% → `herido`; Especial u Over → `ataque`; si no → `normal`. Acción `formaAzar`: una forma al azar del ejecutor a cada destino. La forma que elige el dueño en su turno reemplaza a la anterior y sus efectos no pierden duración al final de esa ronda (con `dur: 1` duran una ronda completa, hasta su siguiente turno).
- **Pasiva `inmuneCon: [efectos]`**: mientras tenga todos esos efectos no recibe daño de ningún tipo ni debuffs nuevos (p. ej. Proyección Astral: Provocación + Mega Provocación).
- **Líder `alAliadoRecibeDebuff { acción }`**: cada vez que a un aliado le entra un debuff de un enemigo, la acción se ejecuta sobre ese aliado (p. ej. Una Nueva Esperanza: `bonoPermanente hpPct .05`, sin tope).
- **`golpesPorConteo` con `min`**: golpea al menos `min` veces aunque el conteo sea 0.

## Piezas de Obi-Wan Kenobi (2026-11-10)
- **Líder `alBloquear { acción }`**: cada vez que el líder **bloquea** un movimiento enemigo, ejecuta la acción (p. ej. General Kenobi: `reducirCooldown` 2, `azar`, a `todosAliados` = baja 2 el cooldown de un movimiento al azar de cada aliado, incluido él).
- **`bonoPermanente` con `por: 'cargasPropias'` y `efecto`**: multiplica el bono por las cargas de ese contador de quien lo usa, sin gastarlas (p. ej. Defensa Inquebrantable: +2% HP máx. a cada aliado por carga de Soresu).
- **Destino `{ enemigoAzarSinMega: id, cantidad? }`**: un enemigo al azar que no tenga la versión Mega de ese efecto (p. ej. Over de Obi-Wan: Mega Aturdimiento por cada 5 cargas consumidas). Con `cantidad: N`, hasta N enemigos distintos (p. ej. Dark Wukong: 3).
- **Pasiva `alRevivir { prob, accion }`**: cada vez que revive, por cualquier medio (su pasiva, reliquia, un aliado), tira `prob` y ejecuta la acción o lista de acciones (p. ej. Wukong: 30% de transformarse en Dark Wukong y dar Mega Aturdimiento a hasta 3 enemigos).
- **Pasiva `multiplicaDano: N`**: multiplica el daño de todos sus golpes (no el de DoT). P. ej. Dark Wukong ×3.
- **Transformación `hastaMorir: true`**: la forma no tiene turnos ni es permanente; dura hasta que caiga, y al caer vuelve a su forma base (antes de revisar si revive). Al transformarse, cooldowns como cualquier transformación (Over con su cooldown completo).
- **`consumeCargas` + `bonoPorCarga`**: si el contador consumido por el movimiento da bono por carga, también se pierde el bono de las cargas gastadas.
- **Marca `soresu`** (contador, máx. 10): +2% Armadura y +1 de Bloqueo por carga.

## Piezas del Capitán América (2026-11-02)
- **Pasiva `porHpPerdido { cada, bono }`:** por cada tramo completo de HP que le falta, suma esas estadísticas (Capitán América: cada 10%, +5% Armadura, +5% Resistencia y +2% Bloqueo). Sube y baja con su HP y respeta los topes de cada estadística.
- **Buffs y Escudo con `prob`:** una acción `efecto` de buff o `escudo` puede indicar `prob`. Sin ella siguen aplicándose siempre; nunca tiran Puntería.
- **`ordenarBasico` con `todos` y `alObjetivo`:** `todos` hace actuar a quien lo usa y a todo su equipo, sin marca; `alObjetivo` manda los Básicos de un objetivo al enemigo elegido (si ya no es válido, a otro al azar). Los de área, propios o a un aliado funcionan normal. Con control o el Básico silenciado no actúan.

## 26. Misiones diarias y Runas de Portal (2026-10-26, `docs/sql/016_misiones_runas.sql`)
- **Meta:** Runas de Portal escasas (2026-12-04): sin misiones que las den; sobre todo de la Arena (~1 cada 18 victorias) y la liga semanal.
- **13 misiones diarias** (2026-12-04: la 4 y la 14, que daban Runa de Portal, quedan suspendidas, `docs/sql/049_runas_portal_escasas.sql`) (se renuevan a medianoche, hora de México; menú → 📜 Misiones, con contador de premios listos). Textos en `js/datos/misiones.js`, que debe coincidir con `public._misiones()`.

| # | Misión | Dificultad | Premio |
|---|---|---|---|
| 1 | Gana 2 batallas de Campaña | Fácil | 3,000 oro |
| 2 | Juega 3 combates de Arena | Fácil | 3,000 oro |
| 3 | Equipa o cambia 1 reliquia | Fácil | 10 Polvo Arcano |
| 5 | Abre 1 sobre | Media | 20 Polvo Arcano |
| 6 | Gana 3 etapas de Campaña con 3★ | Media | 10 Fragmentos |
| 7 | Supera la oleada 20 de la Horda | Media | 20 Trofeos de Orco |
| 8 | Gana 10 combates de Arena | Difícil | 20,000 oro + 10 Fragmentos |
| 9 | Supera la oleada 40 de la Horda | Difícil | 60 Trofeos + 20 Fragmentos |
| 11 | Ataca al Jefe de Raid 1 vez | Fácil | 3,000 oro |
| 12 | Reclama 1 cofre del Jefe de Raid | Fácil | 10 Polvo Arcano |
| 13 | Causa 25,000 de daño o más con una sola llave | Media | 1 Vale de sobre |
| 15 | Supera la ronda 30 contra el Jefe de Raid | Difícil | 1 Sobre Relics of Power + 25,000 oro |
| 10 | Completa 10 misiones diarias | Final | 1 Vale de sobre |

- **Contadores en el servidor** (tabla `misiones_diarias`, disparadores): aperturas de sobres (`sobre`, `vale`, `reliquias`), reliquias equipadas, oleada máxima del día en la Horda, ataques de Arena y Arena en vivo terminados; la Campaña suma desde `campana_completar`. La misión final cuenta 10 de las otras (no hace falta cobrarlas antes). Las del Jefe de Raid valen para cualquier jefe y un ataque cuenta si termina con daño (`docs/sql/029_misiones_raid.sql`).
- **Fuentes de Runa de Portal** (desde 2026-12-04, `049`): Arena 5.5% solo al ganar (~1 cada 18 victorias; también en vivo, solo el ganador, sin aviso en pantalla) · recompensas semanales de liga · regalo inicial de 3. Nada más: ni la Tienda, ni la Campaña, ni los hitos de la Horda dan Runas de Portal (`docs/sql/019_runas_portal_fuentes.sql`).

## 27. Juego en segundo plano (2026-10-27)
- Con la ventana oculta, tapada o minimizada el navegador deja de dibujar y frena los temporizadores de la página. `js/ui/graficos.js` crea un **Worker** (`reloj`) que no sufre ese freno:
  - `temporizar(fn, ms)` (y `wait`) usan su reloj; devuelve una función para cancelar. Úsalo en vez de `setTimeout` en todo lo que mueve la partida (esperas, series de Campaña, VS, turno en vivo, oleadas de la Horda).
  - Si GSAP lleva más de 150 ms sin cuadro, el Worker lo empuja con `gsap.ticker.tick()` (unas 5 veces por segundo): las animaciones terminan a tiempo real y la batalla sigue en Auto. Con la ventana a la vista no hace nada.
- Para jugar sin mirar: Auto encendido + Horda (sigue sola) o una serie de repeticiones de Campaña.

## 28. Récords de la Horda (2026-10-30, `docs/sql/020_horda_ranking.sql`)
- `horda_ranking(p_horda)`: la mejor oleada de cada jugador en esa Horda (empate: quien la alcanzó primero), top 50 + mi puesto (`yo`). Pública (anon y authenticated): solo nombre, oleada y fecha.
- Se ve en la pantalla de Hordas, al final del panel derecho (🥇🥈🥉, mi fila resaltada; si estoy fuera del top 50, mi puesto aparece abajo tras “⋯”).

## 29. Escudos estilo Raid (2026-10-31)
- El Escudo es el **buff 🛡️ `shield`** y su cantidad vive en el buff (`valor`); `p.escudo` lo lee y lo escribe. Absorbe el daño antes que el HP (la Penetración de escudo lo atraviesa en parte).
- **Dura 1 o 2 rondas** (`dur` de la acción `escudo`) y desaparece al expirar, al gastarse por completo, al **disiparse** o al **robarse** (Wukong, Skeletor…). Bloquear Buffs impide recibirlo.
- **Se suma**: si ya tiene Escudo, la cantidad nueva se suma y **conserva la duración que le quedaba** (no se renueva).
- La cantidad es siempre un **% del HP máx. de quien lo pone**, nunca del daño causado o recibido (así no escala con los enemigos de la Horda). Ya no existen `base: 'recibido'` ni `base: 'danoCausado'`.
- Escala de diseño: básico o pasiva que se activa seguido → 50% (1 ronda; 25% si es automática cada ronda o a todo el equipo); especial → 100% propio / 50% al equipo (1–2 rondas); Over o con condición → hasta 200% propio / 100% al equipo (2 rondas).
- Los orcos pueden disipar: Maldición del Brujo Orco (todos los buffs del objetivo) y Lluvia Vil de Gul'dan (1 buff a cada enemigo).

## 30. Rival en Arena y compra de varios sobres (2026-11-01)
- **Arena:** durante la batalla, una placa muestra al jugador del equipo rival (nombre, liga y puntos; "Defensa de práctica" si es un bot) y la partida arranca con el anuncio "⚔️ vs Nombre". Usa el `rival` que ya devuelve el servidor, sin SQL nuevo.
- **Tienda:** cada sobre de pago tiene botones ×5, ×10 y ×20 (se desactivan si no alcanza el oro). El cliente llama al servidor una vez por sobre (`abrir_sobre` / `abrir_sobre_reliquias`), así que cada sobre se cobra y se valida igual que uno suelto, y las garantías de reliquias siguen contando. Si algo falla a medio camino (oro, espacio), se revela lo que sí salió y se avisa cuántos se abrieron.
- La apertura de muchos sobres junta todas las cartas en una sola revelación: cartas chicas en una lista que se desplaza sola, volteo rápido, y "¡NUEVO!" solo en la primera copia de un campeón nuevo.

## 31. Buscar reliquias por atributo (2026-11-01)
- En la ficha del campeón, al elegir un espacio de reliquia, el selector **Buscar por atributo** muestra solo las reliquias que dan ese atributo, de mayor a menor (suma su línea plana y sus tiradas) y con el valor en cada miniatura. Las que aún no se pueden equipar por estrellas van al final. HP, Daño y Velocidad planos y sus versiones en % son opciones separadas. Solo ofrece atributos que existen entre las reliquias de ese espacio.

## Piezas nuevas (2026-11-03, Nezuko Kamado)
- **Buff Aura de Luz** (`auraLuz`, tag Curación): las curaciones que recibe el portador se multiplican ×2 (`BUFFS.auraLuz`). No duplica el daño que la Quemadura Solar hace con esas curaciones.
- Gatillo de pasiva `alRecibirDano`: cualquier daño recibido (golpe, DoT o efecto). Con `unaVezPorMovimiento`: una vez por ataque.
- Pasiva `danoPorCuracion { pct }`: pct de lo que realmente sanó cada curación del dueño se reparte al azar como daño por efecto entre los enemigos (aplica Armadura y Escudo). Ese daño no activa `alRecibirDano`, para que dos Nezuko no se reboten sin fin.
- `reducirCooldown` con `azar: true`: baja una sola habilidad al azar entre las que estén en cooldown, sin contar el movimiento que se está usando.

## Piezas nuevas (2026-11-03, Jon Snow)
- **Líder** `alEnemigoAoe { prob, id, dur }`: cuando un enemigo usa un movimiento de área, antes del ataque cada aliado tira `prob` de ganar ese buff (Príncipe Prometido: Esquiva Área, así que puede esquivar ese mismo ataque).
- Pasiva `revivirRonda { prob, hp, alRevivir }`: si está muerto, al inicio de cada ronda tira `prob` de revivir con `hp`, una vez por partida, y ejecuta `alRevivir`.
- `ordenarBasico` con `categoria` (otro movimiento en vez del Básico), `otros` (sus aliados, sin marca), `soloListo` (solo si lo podría usar ahora: cooldown, Silencio, Miedo, requisitos y conveniencia) y `gastaCooldown`. No encadena órdenes.
- Condición `objetivoTeniaDebuff`: el objetivo tenía algún debuff antes del golpe.

## 34. Aviso de nueva versión (2026-11-03)
- El juego revisa cada 2 minutos, al volver al menú y al volver a la pestaña si el `Last-Modified` de la página en el servidor es más nuevo que el de la cargada. GitHub Pages lo cambia en cada publicación, así que no hay que subir ningún número de versión a mano.
- Si hay una nueva, el menú muestra abajo al centro **Actualizar nueva versión**. El botón vuelve a pedir los archivos `.js` y `.css` al servidor y recarga la página. No aparece en batalla, para no sacar a nadie de un combate.

## 33. Panel social (2026-11-03, `docs/sql/024_social.sql`)
- **En línea:** panel a la izquierda del menú (con sesión). Cada jugador avisa cada 15 s; cuenta como en línea si avisó en los últimos 70 s. Estado Libre o En combate.
- **Chat:** global e individual, 300 caracteres, 1 mensaje por segundo, se guarda 7 días. Los privados solo los leen sus participantes, también si llegan sin estar conectado. Sin herramientas de moderación por decisión del usuario.
- **Desafíos amistosos:** 30 s para aceptar o rechazar y 60 s para elegir 5 campeones de la colección; al acabarse el tiempo se completa con lo elegido, luego el Ataque de la Arena y luego al azar. La batalla usa la técnica de la Arena en vivo (`arena.amistoso`), sin premios, puntos ni ataques diarios. Rendirse avisa al rival al instante. Las dos pantallas deben tener la misma `VERSION`.
- `arenaVivo.js`: el latido pide el turno que espera y el otro reenvía esa decisión si se perdió.

## 32. Horda: cobro seguro y Continuar partida (2026-11-01, `docs/sql/022_horda_reanudar.sql`)
- **Cobro seguro:** el juego no empieza la siguiente oleada hasta cobrar la anterior. Sin conexión reintenta solo, y si la respuesta se perdió, el servidor devuelve el mismo premio sin pagarlo otra vez.
- **Continuar partida:** el combate se reconstruye con semilla + oleadas + decisiones (`motor/hordaReanudar.js`), así que retoma el turno exacto y recargar no cambia la suerte. Cada decisión se guarda en el dispositivo; al terminar cada oleada, también en el servidor (en otro dispositivo se retoma desde el inicio de esa oleada).
- Salir de la batalla ya no cierra la partida: la cierran Retirarse, caer o abrir otro portal. Las estrellas y reliquias quedan congeladas al abrir el portal.
- Si una actualización impide reconstruirla, la partida se cierra y se devuelve la Runa (máximo 1 por día). El botín ya cobrado se conserva.

## 35. Jefe de Raid (2026-11-04, `docs/sql/026_jefe_raid.sql`)
- **Sin clanes:** todos los jugadores atacan la misma barra de HP por dificultad. Se reinicia a medianoche, hora de México. Derrotar una dificultad abre la siguiente para todos, y queda abierta.
- **Llaves:** 1 cada 6 horas, máximo 4. Cada ataque gasta 1. Abandonar cuenta el daño hecho hasta ese momento.
- **Batalla:** 5 campeones propios con sus estrellas y reliquias (congeladas al entrar) contra un jefe. Sin límite de rondas: termina cuando cae tu equipo o el jefe. Cada ronda, el jefe y sus invocaciones hacen más daño (ver sección 40).
- **Valores base** (HP · rangos · oro del cofre 4, sin duplicar · polvo · runas · reliquia Rara/Especial/Épica · receta):
  - Fácil: 500,000 · 5k/20k/40k/80k · 47,500 · 20 · 0 · 30/5/0% · 1.5%
  - Normal: 1,000,000 · 4k/16k/32k/64k · 95,000 · 40 · 1 · 40/10/0.5% · 3%
  - Difícil: 1,670,000 · 3k/12k/24k/48k · 165,000 · 70 · 1 · 50/15/1% · 4.5%
  - Brutal: 2,500,000 · 2k/7k/14k/28k · 257,500 · 110 · 2 · 60/25/2% · 6%
  - Pesadilla: 3,330,000 · 1.5k/5k/10k/20k · 375,000 · 160 · 3 · 70/35/3% · 7.5%
- **Cofres:** uno por dificultad y día, según el daño total del jugador. Pagan 25, 50, 75 y 100% de oro, polvo y runas. Las reliquias no cambian con el cofre. Se reclaman al derrotar al jefe o al cerrar el día. Si el jefe cayó, se duplican oro, polvo y runas; reliquias y receta no.
- **Receta:** 1 tirada por jugador y día, al cerrar el día, en la dificultad más alta donde alcanzó cofre. Usa `_dar_receta`.
- **Administrador:** un solo porcentaje (`admin_raid_escala`) escala HP y rangos de todas las dificultades. También mueve la barra de hoy, en proporción.
- **Verificación:** `docs/supabase/verificar-raid.ts` repite el ataque con `repetirRaid` y cuenta ese daño. Está apagada hasta publicar la función y ejecutar `update public.raid_config set verificar = true;`. Mientras esté apagada, el servidor acepta el daño que reporta el juego.
- **Piezas nuevas del motor (universales):**
  - `ciclo` en la ficha: orden fijo de movimientos; la IA solo elige objetivo (`cicloI` guarda la posición).
  - `rival.barra { hp, total }`: el HP real es la barra compartida. `stats.hp` queda como **HP de referencia** para los efectos por % de HP máx.
  - `rival.limiteRondas`: límite de rondas por modo.
  - `rival.furiaRonda { desde, dmgPct, texto }`: el equipo rival gana daño cada ronda desde `desde`.
  - `rival.dmgPct`: daño por dificultad sin tocar el HP.
- **Lich King jefe** (`js/datos/jefes/lich-king.js`, ficha distinta del campeón): Daño 175, Velocidad 100, Armadura 20%, Resistencia 50%, HP de referencia 3,000. Inmune a Control. Ciclo: Invierno sin Remordimiento → Segador de Almas → Invierno → Segador → Furia de Frostmourne. Daño por dificultad: ×1, ×1.25, ×1.5, ×2, ×2.5 (175, 219, 263, 350 y 438).
- **Campo:** `js/ui/ambiente.js`. Fondo propio, nieve constante y un efecto por movimiento (campo `ambiente` de la ficha): `ventisca` (tormenta de nieve), `rayos` (rayos de hielo), `furia` (destello, tormenta máxima y rayos a todos). Cada campeón caído manda su alma al jefe. 

## 36. Ajustes del Jefe de Raid, Sindragosa y desfragmentar en lote (2026-11-04, `docs/sql/027_raid_ajustes.sql`)
- **Llaves:** máximo 2; sigue llegando 1 cada 6 horas.
- **Reliquias:** dependen de la dificultad y del cofre. El cofre 1, 2, 3 y 4 da 25, 50, 75 y 100% de esta tabla (Rara/Especial/Épica): Fácil 30/5/0 · Normal 45/12/3 · Difícil 60/20/8 · Brutal 75/30/16 · Pesadilla 90/45/30. No se duplican si el jefe cae.
- **Resultados:** el título sale en rojo solo si tu equipo cayó. Llegar a la ronda 30 o derrotar al jefe no se ve como derrota.
- **Carta de jefe** (`arteCarta` en la ficha): solo la imagen completa, sin nombre, barra ni estadísticas. Los datos siguen en el panel y en la barra compartida.
- **Aura de jefe** (`auraJefe`: `hielo`, `fuego` u `oscuro`): corona que late, partículas y ondas, con los colores de `AURAS_JEFE` en `js/ui/carta.js`.
- **Sindragosa** (invocación, Legendario, `js/datos/invocaciones.js`): la invoca Furia de Frostmourne. Actúa 2 veces y se puede Disipar. Al aparecer aplica Desgaste a todos los enemigos; cada turno, Aliento de Escarcha: 70% a todos, con 25% de Congelación. Los Escudos la frenan normalmente (`ignoraEscudo` sigue disponible en el motor para otros golpes de invocación).
- **`vuelo: true`** en una invocación: en el campo del jefe aparece grande en el centro por 2 segundos, lanza rayos de hielo en todas direcciones y trae tormenta y sacudida, al ser invocada y al atacar (`vueloInvocacion` en `js/ui/ambiente.js`). Su imagen está recortada, así que se ve sólida.
- **`VERSION`** ahora incluye a los jefes y las invocaciones, sin sus datos solo visuales (imagen, color, aura, descripción…). Con fichas nuevas, una función `verificar-raid` vieja acepta el daño reportado en vez de rechazarlo.
- **Función `verificar-raid`:** se genera con `node prototipo/herramientas/empaquetar_verificador.mjs` y lleva el motor adentro. Hay que generarla y publicarla otra vez cuando cambien las fichas, las invocaciones o el motor de combate. Un cambio solo en el motor no cambia `VERSION`, así que en ese caso **se debe publicar antes de que los jugadores ataquen**: una repetición que no coincide cuenta 0 de daño.
- **Panel social:** se minimiza con «–» y se abre con 💬, también en pantallas grandes. Se recuerda en cada dispositivo.
- **Seleccionar para desfragmentar** (Colección → Campeones): el jugador marca campeones con copias (por defecto todas; − / + ajustan) y `desfragmentar_varios(p_lista)` los desfragmenta juntos. Cada copia da **solo 1 o 2 fragmentos de Runa** (docs/sql/031). Reemplaza a «Desfragmentar todas».
- **Polvo Estelar** (columna `inventario.frag_otros`, antes «otros fragmentos»): sale de los cofres del Jefe de Raid (Madera 15%, Plata 25%, Oro 40%, Arcano 60%; 5/8/12/18/25 según la dificultad; ×2 si el jefe cae), de las oleadas de jefe de cualquier Horda (30%: 5 en la 10, 8 en la 20, 12 en la 30, 15 de la 40 en adelante) y del fin de temporada de la Arena (Plata 20 … Leyenda 300, `TEMPORADA_ESTELAR`).

## 37. Sonido de chat privado (2026-11-04)
- Evento `mensajePrivado` (`assets/audio/sfx/mensaje-privado.mp3`): suena al recibir un chat privado, en cualquier pantalla y aunque esa conversación esté abierta. No suena con el chat global ni con tus propios mensajes. También suena si el privado llega por el latido (sin Realtime o recibido sin estar conectado). Respeta el silencio y el volumen de efectos.

## 38. Música exclusiva de cada Jefe de Raid (2026-11-04)
- La ficha del jefe indica su pista con `musica` (una clave de `MUSICA` en `js/datos/sonidos.js`). Solo suena en la batalla contra ese jefe. Lich King: `jefeLichKing` (`assets/audio/jefe-lich-king-arthas.mp3`, Arthas, My Son). Se repite al terminar. `VOLUMEN_MUSICA` iguala pistas grabadas más bajas, por archivo (batalla-2: 2.5, batalla-3: 2, Lich King: 2). Para un jefe nuevo: copiar el MP3 a `assets/audio/`, agregar su clave y ponerla en la ficha. No cambia `VERSION`.

## 39. Filtro por buff o debuff y Over de Yorichi (2026-11-04)
- **Selector de equipos:** además del rol, se puede filtrar por un buff o debuff. La lista sale de leer cada ficha (`js/datos/efectosCampeon.js`: movimientos, pasiva, líder, transformaciones e invocaciones), así que un campeón nuevo aparece solo. Se aplica en todos los selectores que usan `renderEquipo`. La Colección (pestaña de campeones) tiene el mismo filtro, y muestra también a los que aún no tienes.
- **`reducirCooldown` con `prob`:** la reducción puede tener probabilidad.
- **Yorichi, Las 13 Posturas del Sol:** cooldown 7, 13 golpes de 50%, y cada crítico tiene 50% de probabilidad de bajar 1 su cooldown.

## 40. Daño creciente del Jefe de Raid (2026-11-04)
- **Regla:** el jefe y sus invocaciones suben de daño cada ronda: rondas 1–5 +5% · 6–10 +10% · 11–15 +15% · 16–20 +20% · 21–25 +25% · 26–30 +50% · desde la 31 +100%. Acumulado: +25% en la ronda 5, +75% en la 10, +150% en la 15, +250% en la 20, +375% en la 25, +625% en la 30. No hay límite de rondas (`limiteRondas: Infinity`).
- **Sobre la dificultad:** el % se calcula sobre el daño de esa dificultad, no sobre el daño base. En Pesadilla (×4), +20% significa ×4.8.
- **Datos:** `FURIA_RAID` en `js/datos/jefes/raid.js` (`tramos` por ronda; `furiaAcumulada(ronda)` da el total). La pantalla de batalla muestra «Daño del jefe: +N%».
- **`REGLAS_RAID`** (`js/datos/jefes/raid.js`): subir este número al cambiar cómo se pelea contra el jefe. Junto con la dificultad, el límite de rondas y `FURIA_RAID`, entra en `VERSION`, así que una función `verificar-raid` vieja acepta el daño reportado en vez de contar 0. Después hay que generarla y publicarla otra vez.

## 41. Ventana de premios del Jefe de Raid (2026-11-04, `docs/sql/028_raid_reclamado.sql`)
- Reclamar un cofre o ganar una receta abre una ventana con el estilo del botín de la Horda: emojis, la imagen de la Runa de Portal y la de cada reliquia.
- `raid_estado` indica si ya reclamaste el cofre de cada dificultad, y la pantalla lo muestra junto a tu daño. Un cofre reclamado sale de «Tus cofres».

## 42. Hemorragia contra jefes (2026-11-04)
- Contra un Jefe de Raid crece 10 veces más lento (+0.1 puntos por golpe, `CRECE_HEMO_RAID`), porque su barra no se acaba en una pelea y sin esto crecía hasta 300%. Contra todos los demás sigue igual (+1 por golpe).

## 43. Rangos de daño de los cofres (2026-11-04, `docs/sql/030_raid_rangos.sql`)
- Sustituyen a los de la sección 35. Valores al 100% (cofres 1 a 4): Fácil 15k/75k/150k/250k · Normal 30k/110k/225k/375k · Difícil 60k/150k/300k/500k · Brutal 90k/225k/450k/750k · Pesadilla 120k/300k/600k/1M.
- Calibración: una cuenta avanzada con 3 llaves debe quedar en el cofre 2 de Difícil.

## 44. Prueba de administrador en el Jefe de Raid (2026-11-04)
- Un administrador puede abrir cualquier dificultad, también bloqueada o ya derrotada, con «🧪 Probar como admin», con su cuenta y el HP completo. La batalla corre solo en su pantalla (`raid.prueba`): el servidor no se entera, así que no gasta llaves, no da recompensas y no cuenta para el ranking, las misiones ni la barra de todos.

## 45. Herramienta de pruebas (2026-11-04)
- El botón 🧪 Pruebas de la batalla solo aparece al administrador y solo en Partida rápida.

## 46. Sonido de la tormenta de nieve (2026-11-04)
- Evento `ventisca` (`assets/audio/sfx/ventisca.mp3`, 4.4 s): suena junto con la tormenta del campo del jefe (Invierno sin Remordimiento, Furia de Frostmourne y Sindragosa), como máximo una vez cada 1.5 s. Los rayos de Segador de Almas no lo usan.

## Piezas nuevas (2026-11-05, Superman)
- **Líder `alFinalRonda { acción }`:** al final de cada ronda (antes de bajar duraciones) el líder ejecuta la acción. P. ej. Símbolo de Esperanza.
- **Acción `absorberEfecto { efecto, carga, max }`:** quita ese efecto de **todos** (aliados y enemigos) y el destino gana 1 carga por cada uno quitado (`max` opcional; sin él no hay tope).
- **Pasiva `absorbeCriticos { bono }`:** si un aliado va a recibir un golpe **crítico** de un enemigo, el dueño recibe el 100% de ese daño en su lugar, con su propia Armadura, y gana `bono` (estadísticas permanentes, sin tope). Se resuelve antes que `protector`. No funciona si el dueño tiene Control.
- **`curar` con `base: 'danoCausado'`:** al final de un movimiento, cura un % del daño total que causó ese movimiento.
- **Marca `energiaSolar`** (contador de Superman, sin máximo): la da Símbolo de Esperanza y la gasta Superflare (`consumeCargas`, +25% por cada una).

## Piezas nuevas (2026-11-07, Anakin Skywalker / Lord Vader)
- **Buff Contraataque** (`counter`): cuando un enemigo lo ataca (un objetivo o área), responde con su **básico** contra el atacante, una vez por movimiento enemigo. No gasta su turno ni cooldown. No responde con Control.
- **Buff Asistir** (`assist`): cuando un **aliado** usa su ataque **Especial** (en su turno, que golpea enemigos), se une con su básico: al mismo objetivo si el Especial es a un enemigo de un golpe; si es de área o de varios golpes, a un enemigo al azar.
- Pasiva `respondeFueraDeTurno { texto }`: cuando un enemigo usa una habilidad **fuera de su turno** (contraataques, asistencias, reacciones de pasivas), le responde con su básico.
- **Profundidad de respuestas** (`PROF_REACCION = 3` en `reglas.js`): cada respuesta (Contraataque, Asistir, fuera de turno) sube un nivel; a partir del 3.º ya nada responde. No hay ciclos aunque se enfrenten dos Anakin.
- Condiciones `objetivoConDebuff` (el objetivo tiene algún debuff), `criticosMin: N` (efectos `final`: el movimiento asestó N o más críticos a enemigos), `objetivoVivo` (el objetivo sobrevivió) y `propioHpMenor: x` (el dueño tiene menos de x × su HP máx.).
- Acciones `duplicarCargas { efecto }`, `consumirCargas { efecto, cantidad }` (con `bonoPorCarga`, pierde también el bono de esas cargas) y `convertirEfecto { de, en }` (quita `de` y aplica `en` sin tirada; respeta inmunidades).
- `ganarCargas` con `porBuffObjetivo: N`: N cargas por cada buff del objetivo golpeado (en efectos por golpe cuenta en cada golpe). `turnoExtra` con `maxPorRonda` y `clave`: tope de turnos extra por ronda de esa acción.
- `bonoPorCarga` con `bonos: { stat: pct, ... }`: varias estadísticas por carga. `transformarConCargas` con `conserva: true`: no consume las cargas al transformarse.
- Pasiva con gatillo `alEnemigoRecibeEfecto` + `filtro: { efectos }`: cuando a un enemigo le entra alguno de esos efectos (de cualquier fuente). Pasiva con `si: [condiciones]` (deben cumplirse todas) y `tambien: [{ gatillo, si, accion }]` (gatillos extra de la misma pasiva).
- `filtro: { tipoEfecto: 'buff' | 'debuff' }`: cualquier efecto de ese tipo (Padmé: 50% de Confusión a cada enemigo que recibe un buff). Pasiva `devolverLimpiados: true`: cada debuff que limpia de un aliado se copia (misma intensidad y duración) en un enemigo al azar, con su Tirada de Puntería; las copias no se vuelven a copiar. Acción `disipar` cuenta lo disipado: `curar { porCada: 'disipados' }` en un efecto `final` cura una vez por cada buff disipado en todo el movimiento (Orden de Fuego).
- Pasiva `acumulaEscudos: true`: suma en secreto todo el daño que absorben los Escudos de su equipo (cualquier fuente). Acción `liberarReserva { sinArmadura, texto }`: lo descarga como daño por efecto en un enemigo al azar y vuelve a 0 (Doctor Doom, Castigo del Dios Emperador).
- Buff **Escudo Sagrado** (`escudoSagrado`): sin duración; bloquea los próximos 2 golpes enemigos (ni daño ni efectos, como Esquivar pero seguro); cada golpe gasta 1; si lo recibe otra vez vuelve a 2 (no se acumula); se puede disipar; no frena DoT. Movimiento `bonoPorUso: X`: después de cada uso, +X al daño de ese movimiento toda la partida (Thestalos: +20%).
- Al transformarse, los `efectosPermanentes` de la pasiva anterior que la nueva no declara se pierden (Contraataque y Asistir son solo de Anakin).
- Marca **Héroe Caído 🌑** (contador de Anakin, sin máximo): +1% Daño, +1 Prob. Crítico, +1 Daño Crítico, +1% Velocidad y +1 Penetración por marca. Con 30, Anakin se transforma para siempre en **Lord Vader** y las conserva.

## Piezas nuevas (2026-11-17, notificaciones, perfil y Poder · SQL 043)
- **Poder de equipo** (`js/motor/poder.js`, sin DOM): estadísticas finales de cada campeón con estrellas y reliquias (sin buffs ni líder): `HP × 0.5 + Daño × 4 + Velocidad × 2 + 400 × (secundarias sobre BASE_COMUN)`; el equipo suma sus 5. Sin datos de cuenta (Defensa de práctica) usa el equipo de la ficha.
- **Notificaciones** (tabla `notificaciones` + Realtime): triggers en `arena_combates` (al terminar un ataque a una Defensa: `defensa` con atacante, cayó, puntos y venganza) y en `arena_jugadores` (recompensas nuevas en `avisos` → `semana`/`temporada`; cambio de liga dentro de la temporada → `liga`). Se guardan 30 días; el cliente muestra las 50 últimas.
- **Mejor récord y totales**: `arena_jugadores.mejor` (máximo de puntos alcanzado) y `total_v`/`total_d` (ataque + defensa de toda la vida), mantenidos por el trigger `arena_registro`.
- **Repetición** (`arena_repeticion`): misma semilla, mismos datos de cuenta (`equipo_atk`/`equipo_def`) y las decisiones guardadas de los dos lados; si el juego cambió y una decisión ya no es válida, la repetición se corta y muestra el resultado real.
- **Auto-batalla de Arena** (`js/motor/autoBatalla.js`, sin DOM): `jugarCombateIA(fila)` juega un combate registrado con la IA en los dos lados (Ataque con `semillaAtaqueIA`, Defensa con `semillaIA`, como siempre), devuelve `{ gano, decisiones }` y pasa `repetirCombate`. La Edge Function `verificar-raid` lo usa con `{ accion: 'auto' }` para los combates marcados `arena_combates.auto = 'pendiente'` y los cobra con `arena_auto_resultado` (solo llave de servicio).

## Piezas nuevas (2026-11-17, Blast)
- **Gatillo `alAliadoHpBajo`** (entrada de pasiva con `hp`: umbral, 0.30 por defecto): la **primera** vez que cada aliado (no él mismo) queda vivo con ese % de HP o menos se ejecuta la acción, **una vez por aliado y por partida**; `ctx.objetivo` = ese aliado. Se revisa al terminar cada movimiento y cada paso del combate. P. ej. Al Rescate de Blast: Escudo del 50% de su HP máx. (2 rondas) al aliado y 1 Cubo de Dios.
- **Pasiva `redirigirOver { prob, maxPorRonda, texto }`**: cuando un enemigo usa su **Over de un solo objetivo** contra alguien de su equipo, con `prob` (máx. `maxPorRonda` por ronda, no si tiene un Control que le quite el turno) el Over completo (daño y efectos) cae sobre **otro enemigo al azar** (puede ser el propio atacante). P. ej. Agujero Dimensional de Blast (50%, 1 por ronda).
- Marca **Cubos de Dios 🧊** (`cubosDios`, contador de Blast, máx. 5): +1 al inicio de cada ronda, con Portal Dimensional y con cada rescate; Colapso Gravitacional los consume (`consumeCargas { pct: .35, efecto: 'cubosDios' }`).
- Turno extra por movimientos enemigos: `alUsarMovimientoEnemigo` con `filtro.categorias` + acción `turnoExtra { maxPorRonda, clave }` (Blast: Especial u Over, máx. 3 por ronda).

## Piezas nuevas (2026-11-17, Tirion Fordring)
- **Líder `alCurar { prob, efecto, dur }`**: cada curación real (> 0) que un miembro de su equipo da a otro de su equipo tiene `prob` de darle ese efecto al curado (p. ej. La Cruzada Argenta: 25% de Escudo Sagrado).
- **Líder `alAtacarCon { efecto, accion }`**: cada vez que un aliado empieza un movimiento que golpea teniendo ese efecto, el líder ejecuta la acción sobre él (p. ej. con Escudo Sagrado: cura el 20% del HP máx. de Tirion, en cada ataque mientras le dure).
- **Gatillo `alHpBajoPropio`** (con `hp`): la primera vez que él mismo queda con ese % de HP o menos (una vez por partida). P. ej. Paladín de la Mano de Plata (20%): limpia sus debuffs y gana Escudo Sagrado, Protección y Fortaleza.
- **Gatillo `alQuedarSolo`**: cuando caen todos sus aliados y él sigue vivo (una vez por partida). P. ej. Tirion: usa su Over 4 veces seguidas sin activar su cooldown.
- **Revivido**: todo personaje que vuelve a la vida (Revivir, Reanimar, anillo, Esclavo de la Runa…) queda marcado internamente (`revivido`).
- **Acción `ejecutar { soloRevividos, texto }`**: elimina al instante a un enemigo al azar (con `soloRevividos`, solo uno que haya revivido), sin importar Escudo, inmortalidad (Edo Tensei, zonas) ni último aliento. Nunca a jefes.
- **Acción `reanimar`** ahora cuenta cuántos revivió (`ctx.reanimados`) y no revive a quien no puede volver (esclavos de Frostmourne).
- **Condición `ctxCero: [cuentas]`** (efectos `final`): ninguna de esas cuentas del movimiento pasó (p. ej. Una Luz en la Oscuridad cura al equipo si no revivió ni ejecutó a nadie).
- **Curar `base: 'danoCausado'` a `todosAliados`**: cada aliado recibe el daño total del movimiento (p. ej. Luz del Alba).

## Piezas nuevas (2026-11-19, Obi-Wan: Soresu como buff)
- **Efecto con bono por carga** (`bonoPorValor { stat: valor }` en `efectos.js`): el efecto da ese bono × sus cargas (`valor`), calculado en vivo en `stats()`; si lo disipan o lo roban, el bono se va con él (o pasa al ladrón). Soresu es la excepción a la regla de marcas: **buff exclusivo** de Obi-Wan (máx. 10 cargas, sin duración; se disipa y se roba entero): +5% Armadura y +2% Bloqueo por carga. Obi-Wan ya no tiene Armadura ni Bloqueo base.
- **Movimiento `bonoPorCargasPropias { efecto, pct }`**: +pct de daño por cada carga de ese efecto que tiene el atacante, **sin gastarlas** (Tengo el Terreno Elevado: +15% por Soresu).
- **Acción `escudo` con `base: 'danoCausado'`**: Escudo igual al daño total del movimiento (Tengo el Terreno Elevado: a todos sus aliados, 2 rondas).

## Piezas nuevas (2026-11-19, Goku Black)
- **Movimiento `objetivo: 'azar'` con `entre: N`**: primero elige hasta N enemigos distintos y reparte sus golpes al azar entre ellos (si uno cae, el golpe va a otro del grupo; si no queda ninguno, a cualquier enemigo). P. ej. Lazo Divino: 5 golpes entre hasta 3.
- **Condición `ultimoGolpeCritico`** (efectos `final`): el último golpe del movimiento fue crítico (un golpe esquivado o bloqueado no lo es).
- **Acción `detonar` con `soloDelMovimiento` y `factor`**: solo hace estallar las Bombas que puso **ese mismo movimiento** del ejecutor (las demás se quedan), y esas estallan ×factor. Respeta el cupo de estallidos por movimiento. P. ej. Lazo Divino: ×2 si el último golpe fue crítico.
- **Pasiva `bombasPorHpFaltante { cada, pct }`**: las Bombas que coloca hacen +pct de daño por cada `cada` de HP que le falte al colocarlas (el valor queda fijo). P. ej. Goku Black: +10% por cada 10%.
- **Condición `algunGolpeadoTenia`** ahora acepta una lista (cualquiera de esos efectos antes de ser golpeado).
- **Acción `quitarTransformacion`**: devuelve al objetivo a su **forma original**, aunque la forma sea permanente o parte de una cadena (Goku → SSJ → SSJ3 vuelve a Goku). Conserva buffs, debuffs, escudos y cooldowns; cambia los efectos permanentes de la pasiva por los de la forma original. Puede volver a transformarse si cumple su condición. Nunca a jefes. P. ej. Guadaña Divina.

## Piezas nuevas (2026-12-02, Ragnar Lothbrok)

- **Líder `alDanoDoT { tipos, accion }`**: cada vez que uno de esos DoT daña a un enemigo (lo aplicara quien lo aplicara), el líder vivo ejecuta la acción. Sin límite. P. ej. Estratega de Odín.
- **Destino `aliadoAzarConCooldown`**: un miembro vivo del equipo al azar (incluido el propio) con algún movimiento en recarga.
- **Pasiva `revivirSiMuereAliado { hp, turnoExtra }`**: si el portador está muerto y cae un aliado (no invocaciones ni esclavos de Frostmourne), revive al instante con `hp` × su HP máx. Sin límite de veces, también si era el último aliado vivo. Con `turnoExtra`, juega un turno adicional al terminar el turno en curso.
- **Condición `hemorragiasMin`** (efectos `final`): el movimiento convirtió al menos N Sangrados en Hemorragia.
- **Acción `eliminarSiHp { hpMenor, texto }`**: elimina al objetivo golpeado si le queda menos de ese % de HP, sin importar Escudo, inmortalidad ni último aliento (puede revivir después). Nunca a jefes ni mini-jefes. Un golpe esquivado o bloqueado no elimina.
- **`usarMovimiento` con `veces` y `soloContra`**: un movimiento de golpes al azar se ejecuta como uno solo con `veces` × golpes, y cada golpe elige entre los enemigos que tienen alguno de esos efectos en ese momento. Si nadie lo tiene, no se ejecuta. No lo puede usar si el movimiento está silenciado.

## Piezas nuevas (2026-12-03, Nakime)

- **Pasiva `inmuneGolpes`**: mientras viva un aliado suyo, no recibe daño de golpes de un objetivo, multigolpe ni al azar (tampoco de invocaciones que no golpean a todos). El área, los DoT y el daño por efecto sí la dañan, y los efectos de esos golpes sí le entran. `eliminarSiHp` no la elimina con un golpe que no la daña.
- **Pasiva `desviarST { prob, texto }`**: cada ataque enemigo de un objetivo y un golpe contra su equipo puede caer sobre alguien al azar del equipo atacante (incluido el atacante), con daño y efectos. Funciona aunque el portador tenga Control.
- **Acción `atacarSuEquipo`**: el objetivo lanza un ataque al azar de los que tiene listos contra sí mismo o su equipo (al azar si es de un objetivo; a todos si es de área) y ese ataque entra en cooldown. Solo movimientos que golpean; solo cuentan los efectos que caen sobre el golpeado. No si perdería el turno por Control, ni en jefes o mini-jefes.
- **Acción `pasarDebuffs`**: limpia todos los debuffs de su equipo y pone cada uno (misma intensidad y duración) a un enemigo al azar, sin tirada; respeta inmunidades.
- **Acción `repartirBuffs`**: quita los buffs disipables del equipo enemigo y da cada uno a un aliado al azar. Los Escudos se suman.
- **Acción `intercambiarHp { curaJefe }`**: cada aliado cambia su % de HP con el enemigo vivo de su misma posición. No es daño ni curación. Jefes y mini-jefes no cambian: cada uno cura a todo el equipo `curaJefe` × su HP de referencia.

## Piezas nuevas (2026-12-04, Inosuke)

- **Pasiva `reduccionCriticos: X`**: los golpes críticos de enemigos le hacen (1 − X) de su daño total. P. ej. Rey de la Montaña: 50%.
- **Pasiva `sinControl: true`**: el gatillo no se activa si el portador tiene un Control que le quita el turno (Aturdimiento, Congelación con hielo, Posesión).
- **`bonoContra` como lista**: cada entrada `{ efecto, pct }` que cumpla el objetivo multiplica el daño (p. ej. Corte Ondulante Divino: ×2 con Sangrado, ×4 con Hemorragia).
- **`sobrante: { contra: [ids] }`**: el daño sobrante solo pasa a un enemigo con alguno de esos efectos; si no hay, se pierde.
- Inosuke usa el gatillo existente `alEnemigoRecibeEfecto` (Sangrado o Hemorragia, de cualquier fuente, también al convertirse) con `usarMovimiento` `despues` sobre un enemigo al azar, sin límite.

## Modo Práctica (2026-12-08, `docs/sql/050_modo_practica.sql`, `js/ui/practica.js`)
- Reemplaza al botón "Multijugador" del menú. El jugador arma su equipo (solo campeones propios, con sus estrellas y reliquias) o carga uno guardado.
- El rival es la **Defensa de Arena de un jugador al azar** (`practica_rival()`: cualquier liga y temporada, Defensa de 5 campeones activos, nunca uno mismo), jugada por la IA con sus estrellas y reliquias. No se ve antes de pelear ni se puede cambiar o elegir.
- **Sin recompensas:** no crea combate de Arena ni toca puntos, oro, runas, misiones, historial ni notificaciones del rival.
- Resultados: **🎯 Otro combate** (mismo equipo, otro rival al azar), **Cambiar equipo** y **Menú**.

## Piezas nuevas (2026-12-09, Proyección Astral de Luke)
- **Clase de movimiento** (`claseMov`): **AOE** = a todos los enemigos o de área; **MH** = varios golpes; **ST** = un solo golpe.
- **Pasiva `inmuneMovSegun: { efecto: 'st' | 'mh' | 'aoe' }`**: mientras tenga ese efecto, los movimientos enemigos de esa clase no le hacen daño ni le ponen debuffs (los golpes y los efectos de ese movimiento). El daño por turno (Veneno, Quemadura…) y el daño por efecto sí le entran. Luke: Provocación → ST, Mega Provocación → AOE (reemplaza a `inmuneCon`).
- **`formaAzar { extras: { forma: acción } }`**: quien recibe esa forma ejecuta además esa acción (Proyección Astral: Djem So usa un ataque disponible al azar, Soresu marca `bloqueoDoble`, Ataru gana Anticipar 1 ronda).
- **Marca `bloqueoDoble`**: duplica el Bloqueo (tope 50%) mientras dure.
- **`usarMovimiento { categoria: 'disponible', ofensivo: true }`**: solo entre los que golpean enemigos.
