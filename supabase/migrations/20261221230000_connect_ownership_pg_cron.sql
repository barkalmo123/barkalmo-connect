-- Run Page and Group ownership succession checks without a separately billed Render Cron service.
-- pg_cron is already installed in the Barkalmo Connect Supabase project.
select cron.schedule(
  'connect-ownership-succession',
  '*/15 * * * *',
  'select connect.process_due_group_ownership_transfers(); select connect.process_due_page_ownership_transfers();'
);
