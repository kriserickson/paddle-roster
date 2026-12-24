BEGIN;
SET LOCAL lock_timeout = '3s';

ALTER FUNCTION public.update_updated_at_column() SET search_path = '';

CREATE INDEX IF NOT EXISTS players_partner_id_idx ON public.players (partner_id);

ALTER POLICY "Users can view their own players" ON public.players
    USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can insert their own players" ON public.players
    WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can update their own players" ON public.players
    USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can delete their own players" ON public.players
    USING ((SELECT auth.uid()) = user_id);

ALTER POLICY "Users can view their own preferences" ON public.user_preferences
    USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can insert their own preferences" ON public.user_preferences
    WITH CHECK ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can update their own preferences" ON public.user_preferences
    USING ((SELECT auth.uid()) = user_id);
ALTER POLICY "Users can delete their own preferences" ON public.user_preferences
    USING ((SELECT auth.uid()) = user_id);

COMMIT;
