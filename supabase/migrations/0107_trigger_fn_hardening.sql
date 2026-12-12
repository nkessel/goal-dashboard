-- Security advisor fixes (Dec 12). Both are trigger functions, so nothing
-- calls them over the API; this only closes the advisor warnings.
-- 1. keep_life_wheel_keys is SECURITY DEFINER and was executable by anon and
--    authenticated through /rest/v1/rpc. Triggers don't need EXECUTE at fire time.
revoke execute on function public.keep_life_wheel_keys() from public, anon, authenticated;
-- 2. set_updated_at had a mutable search_path. now() resolves from pg_catalog.
alter function public.set_updated_at() set search_path = '';
