-- Явно ограничиваем прямой доступ к таблицам и функциям ролями API.
-- Миграция предназначена для отдельной тестовой базы; production не изменяется.
begin;

revoke all on table public.admins, public.demo_quota from public, anon, authenticated;
revoke all on table public.halls, public.bookings from public, anon, authenticated;
grant select on table public.halls to anon, authenticated;
grant select on table public.bookings to authenticated;

revoke all on function public.is_admin() from public, anon, authenticated;
grant execute on function public.is_admin() to authenticated;
revoke all on function public.availability(text, date) from public, anon, authenticated;
grant execute on function public.availability(text, date) to anon, authenticated;
revoke all on function public.create_demo_booking(text, date, integer, integer) from public, anon, authenticated;
grant execute on function public.create_demo_booking(text, date, integer, integer) to anon, authenticated;
revoke all on function public.change_booking(uuid, text), public.clear_demo_bookings() from public, anon, authenticated;
grant execute on function public.change_booking(uuid, text), public.clear_demo_bookings() to authenticated;

alter function public.is_admin() set search_path = pg_catalog, public, pg_temp;
alter function public.availability(text, date) set search_path = pg_catalog, public, pg_temp;
alter function public.create_demo_booking(text, date, integer, integer) set search_path = pg_catalog, public, pg_temp;
alter function public.change_booking(uuid, text) set search_path = pg_catalog, public, pg_temp;
alter function public.clear_demo_bookings() set search_path = pg_catalog, public, pg_temp;

commit;
