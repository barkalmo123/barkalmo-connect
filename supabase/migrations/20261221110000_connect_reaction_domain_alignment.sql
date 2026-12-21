-- Align persisted reaction kinds with the public Connect domain contract.
-- This migration is additive and must be reviewed before applying to any database.
alter table connect.reactions
  drop constraint if exists reactions_reaction_kind_check;

alter table connect.reactions
  add constraint reactions_reaction_kind_check
  check (reaction_kind in ('like', 'celebrate', 'support', 'insightful'));
