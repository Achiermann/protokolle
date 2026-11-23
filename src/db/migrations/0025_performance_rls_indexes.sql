-- Performance: Supabase advisor fixes for the protokoll_app schema.
--
-- 1. RLS policies call auth.uid() through a scalar subquery, so Postgres
--    evaluates it once per statement instead of once per row
--    (advisor lint auth_rls_initplan). Logic is unchanged.
-- 2. Covering indexes for foreign keys (advisor lint unindexed_foreign_keys).

alter policy booking_project_members_own on protokoll_app.booking_project_members
  using ((user_id = (select auth.uid())));

alter policy changelog_comments_delete on protokoll_app.changelog_comments
  using ((protokoll_app.is_workspace_admin(workspace_id) AND (created_by = (select auth.uid()))));

alter policy changelog_comments_insert on protokoll_app.changelog_comments
  with check ((protokoll_app.is_workspace_admin(workspace_id) AND (created_by = (select auth.uid()))));

alter policy changelog_comments_update on protokoll_app.changelog_comments
  using ((protokoll_app.is_workspace_admin(workspace_id) AND (created_by = (select auth.uid()))))
  with check ((protokoll_app.is_workspace_admin(workspace_id) AND (created_by = (select auth.uid()))));

alter policy changelog_reactions_delete on protokoll_app.changelog_reactions
  using ((protokoll_app.is_workspace_admin(workspace_id) AND (user_id = (select auth.uid()))));

alter policy changelog_reactions_insert on protokoll_app.changelog_reactions
  with check ((protokoll_app.is_workspace_admin(workspace_id) AND (user_id = (select auth.uid()))));

alter policy changelog_reactions_update on protokoll_app.changelog_reactions
  using ((protokoll_app.is_workspace_admin(workspace_id) AND (user_id = (select auth.uid()))))
  with check ((protokoll_app.is_workspace_admin(workspace_id) AND (user_id = (select auth.uid()))));

alter policy changelog_readers_own on protokoll_app.changelog_readers
  using (((user_id = (select auth.uid())) AND protokoll_app.is_workspace_admin(workspace_id)))
  with check (((user_id = (select auth.uid())) AND protokoll_app.is_workspace_admin(workspace_id)));

alter policy changelog_seen_own on protokoll_app.changelog_seen
  using (((user_id = (select auth.uid())) AND protokoll_app.is_workspace_admin(workspace_id)))
  with check (((user_id = (select auth.uid())) AND protokoll_app.is_workspace_admin(workspace_id)));

alter policy profiles_insert on protokoll_app.profiles
  with check ((id = (select auth.uid())));

alter policy profiles_update on protokoll_app.profiles
  using ((id = (select auth.uid())))
  with check ((id = (select auth.uid())));

alter policy workspace_members_delete on protokoll_app.workspace_members
  using ((((user_id = (select auth.uid())) AND (role <> 'owner'::text)) OR (protokoll_app.is_workspace_admin(workspace_id) AND (role <> 'owner'::text))));

alter policy workspace_members_insert on protokoll_app.workspace_members
  with check ((protokoll_app.is_workspace_admin(workspace_id) OR ((user_id = (select auth.uid())) AND (role = 'owner'::text) AND (EXISTS ( SELECT 1
   FROM protokoll_app.workspaces w
  WHERE ((w.id = workspace_members.workspace_id) AND (w.created_by = (select auth.uid()))))))));

alter policy workspace_members_select on protokoll_app.workspace_members
  using (((user_id = (select auth.uid())) OR protokoll_app.is_workspace_member(workspace_id)));

alter policy workspaces_insert on protokoll_app.workspaces
  with check ((created_by = (select auth.uid())));

alter policy workspaces_select on protokoll_app.workspaces
  using (((created_by = (select auth.uid())) OR protokoll_app.is_workspace_member(id)));

create index if not exists idx_booking_project_members_workspace_id on protokoll_app.booking_project_members (workspace_id);
create index if not exists idx_booking_shows_workspace_id on protokoll_app.booking_shows (workspace_id);
create index if not exists idx_changelog_comments_created_by on protokoll_app.changelog_comments (created_by);
create index if not exists idx_changelog_reactions_user_id on protokoll_app.changelog_reactions (user_id);
create index if not exists idx_changelog_readers_workspace_id on protokoll_app.changelog_readers (workspace_id);
create index if not exists idx_changelog_seen_workspace_id on protokoll_app.changelog_seen (workspace_id);
create index if not exists idx_workspace_invitations_invited_by on protokoll_app.workspace_invitations (invited_by);
create index if not exists idx_workspaces_created_by on protokoll_app.workspaces (created_by);
