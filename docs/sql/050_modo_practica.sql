-- Overstrike 2 · Paso 50: MODO PRÁCTICA (2026-12-08).
-- Cómo usarlo: Supabase → SQL Editor → New query → pegar TODO → Run. Se puede volver a ejecutar. Requiere 008 y 010.
-- · practica_rival(): un jugador al azar (de cualquier liga y temporada) que tenga una Defensa de Arena de 5 campeones vigentes.
--   Devuelve su nombre, su Defensa y el equipo de cada campeón (estrellas y reliquias), igual que un ataque de Arena.
-- · No crea combates ni toca puntos, oro, runas, misiones, historial ni notificaciones: la Práctica no tiene recompensas.

create or replace function public.practica_rival() returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_yo uuid := public._yo(); r public.arena_jugadores; v_nombre text;
begin
  if v_yo is null then raise exception 'Inicia sesión para jugar Práctica'; end if;
  select * into r from public.arena_jugadores x
    where x.jugador <> v_yo and cardinality(x.defensa) = 5
      and not exists (select 1 from unnest(x.defensa) d(id) where not exists (select 1 from public.campeones c where c.id = d.id and c.activo))
    order by random() limit 1;
  if not found then return null; end if;
  select nombre into v_nombre from public.jugadores where id = r.jugador;
  return jsonb_build_object('nombre', v_nombre, 'defensa', r.defensa, 'equipo', public._arena_equipo_json(r.jugador, r.defensa));
end $$;

revoke all on function public.practica_rival() from public, anon;
grant execute on function public.practica_rival() to authenticated;
