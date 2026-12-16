-- Lets the MCP connector insert feedback as the signed-in user without passing a user id.
-- The website still sends user_id explicitly; row-level security still requires auth.uid() = user_id.
alter table public.feedback alter column user_id set default auth.uid();
