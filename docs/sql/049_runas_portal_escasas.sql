-- Overstrike 2 · Paso 49: RUNAS DE PORTAL MÁS ESCASAS (2026-12-04).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Se puede volver a ejecutar. Requiere 016, 029 y 035.
-- · Misiones diarias: se quitan por ahora la 4 ("Gana 5 combates de Arena", 1 Runa de Portal) y la 14
--   ("250,000 de daño al Jefe de Raid con dos llaves", 1 Runa + 35,000 oro). La final sigue pidiendo 10 de las otras 12.
-- · Arena: la Runa de Portal sale solo al GANAR, con 5.5% (~1 cada 18 victorias). Antes: 3.3% por combate, ganes o pierdas.
--   Igual en Arena en vivo: solo el ganador tira el 5.5%.
-- · Siguen: la recompensa semanal de liga y el regalo inicial de 3.

create or replace function public._misiones() returns jsonb language sql immutable set search_path = '' as $$
  select '[
    {"id": 1,  "clave": "campana_victorias",  "meta": 2,  "premio": {"oro": 3000}},
    {"id": 2,  "clave": "arena_jugados",      "meta": 3,  "premio": {"oro": 3000}},
    {"id": 3,  "clave": "equipar",            "meta": 1,  "premio": {"polvo": 10}},
    {"id": 5,  "clave": "sobres",             "meta": 1,  "premio": {"polvo": 20}},
    {"id": 6,  "clave": "campana_3estrellas", "meta": 3,  "premio": {"frag_runa": 10}},
    {"id": 7,  "clave": "horda_oleada",       "meta": 20, "premio": {"trofeos": 20}},
    {"id": 8,  "clave": "arena_victorias",    "meta": 10, "premio": {"oro": 20000, "frag_runa": 10}},
    {"id": 9,  "clave": "horda_oleada",       "meta": 40, "premio": {"trofeos": 60, "frag_runa": 20}},
    {"id": 11, "clave": "raid_ataques",       "meta": 1,  "premio": {"oro": 3000}},
    {"id": 12, "clave": "raid_cofres",        "meta": 1,  "premio": {"polvo": 10}},
    {"id": 13, "clave": "raid_dano_1",        "meta": 25000,  "premio": {"vales": 1}},
    {"id": 15, "clave": "raid_ronda",         "meta": 31, "premio": {"tickets_dorados": 1, "oro": 25000}},
    {"id": 10, "clave": "todas",              "meta": 10, "premio": {"vales": 1}}
  ]'::jsonb $$;

create or replace function public._arena_pagar(p_combate uuid, p_gano boolean) returns jsonb language plpgsql security definer set search_path = '' as $$
declare c public.arena_combates; a public.arena_jugadores; d public.arena_jugadores; v_e numeric; v_delta int; v_ddef int := 0;
        v_oro int := 0; v_mult numeric; v_liga text; v_rival int; v_runa int := 0;
begin
  select * into c from public.arena_combates where id = p_combate for update;
  a := public._arena_al_dia(c.atacante);
  if c.defensor is not null then d := public._arena_al_dia(c.defensor); v_rival := d.puntos; else v_rival := a.puntos; end if;
  v_e := 1 / (1 + power(10, (v_rival - a.puntos) / 400.0));
  v_mult := case when c.diario then 1 else .25 end * case when c.defensor is null then .5 else 1 end;
  if p_gano then
    v_delta := round(least(30, greatest(15, 32 * (1 - v_e))) * v_mult);
    if not c.diario then v_delta := least(v_delta, greatest(0, 60 - a.extra_puntos)); end if;
    v_liga := public._arena_liga(a.puntos, public._arena_puesto(c.atacante));
    v_oro := round(public._arena_oro_victoria(v_liga) * case when c.diario then 1 else .10 end);
    update public.arena_jugadores set puntos = puntos + v_delta, victorias = victorias + 1,
      extra_puntos = extra_puntos + case when c.diario then 0 else v_delta end where jugador = c.atacante;
    update public.inventario set oro = oro + v_oro where jugador = c.atacante;
    if c.defensor is not null then
      v_ddef := -round(v_delta * case when c.diario then .5 else 1 end);
      update public.arena_jugadores set puntos = greatest(0, puntos + v_ddef), def_derrotas = def_derrotas + 1 where jugador = c.defensor;
    end if;
  else
    v_delta := -round(least(25, greatest(10, 32 * v_e)) * v_mult);
    update public.arena_jugadores set puntos = greatest(0, puntos + v_delta), derrotas = derrotas + 1 where jugador = c.atacante;
    if c.defensor is not null then
      v_ddef := case when c.diario then 10 else 3 end;   -- (2026-10-26) sin tope diario
      update public.arena_jugadores set puntos = puntos + v_ddef, def_puntos = def_puntos + v_ddef, def_victorias = def_victorias + 1 where jugador = c.defensor;
    end if;
  end if;
  -- (2026-12-04) 5.5% de 1 Runa de Portal solo al ganar (~1 cada 18 victorias); al perder, nada
  if p_gano and random() < .055 then v_runa := 1; update public.inventario set runas_portal = runas_portal + 1 where jugador = c.atacante; end if;
  update public.arena_combates set terminado = true, gano = p_gano, delta = v_delta, delta_def = v_ddef where id = p_combate;
  select * into a from public.arena_jugadores where jugador = c.atacante;
  return jsonb_build_object('delta', v_delta, 'puntos', a.puntos, 'oro', v_oro, 'liga', public._arena_liga(a.puntos, public._arena_puesto(c.atacante)), 'diario', c.diario, 'runa_portal', v_runa);
end $$;

create or replace function public._mision_trg_vivo() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if new.terminado and not old.terminado and new.ganador in ('a', 'b', 'empate') then
    perform public._mision_sumar(new.a, 'arena_jugados', 1);
    perform public._mision_sumar(new.b, 'arena_jugados', 1);
    if new.ganador = 'a' then perform public._mision_sumar(new.a, 'arena_victorias', 1); end if;
    if new.ganador = 'b' then perform public._mision_sumar(new.b, 'arena_victorias', 1); end if;
    -- (2026-12-04) solo el ganador: 5.5% de 1 Runa de Portal
    if new.ganador in ('a', 'b') and random() < .055 then
      update public.inventario set runas_portal = runas_portal + 1 where jugador = case new.ganador when 'a' then new.a else new.b end;
    end if;
  end if;
  return null;
end $$;

revoke all on function public._misiones(), public._arena_pagar(uuid, boolean), public._mision_trg_vivo() from public, anon, authenticated;
