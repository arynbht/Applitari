-- Named versions of a base résumé, and places taken out of My proof.
--
-- The promises kept here:
--   a version is a name and a list of facts in order. It has no words of its own, so it can't claim
--   anything a fact doesn't
--   a fact taken out leaves every version, and can't be put back in one

create table resume_versions (
  id text primary key,
  name text not null check (length(trim(name)) between 1 and 60),
  -- The one a résumé starts from when nobody chose another.
  usual integer not null default 0 check (usual in (0, 1)),
  created_at text not null
) strict;

create unique index resume_versions_by_name on resume_versions (lower(name));
create unique index one_usual_version on resume_versions (usual) where usual = 1;

create table resume_version_facts (
  version_id text not null references resume_versions (id) on delete cascade,
  fact_id text not null references facts (id) on delete cascade,
  position integer not null check (position > 0),
  primary key (version_id, fact_id)
) strict;

create index resume_version_facts_by_fact on resume_version_facts (fact_id);

create trigger versions_hold_facts_you_have before insert on resume_version_facts
when not exists (select 1 from facts where id = new.fact_id and retired_at is null)
begin
  select raise(abort, 'You took that fact out.');
end;

create trigger facts_retired_leave_versions after update of retired_at on facts
when new.retired_at is not null and old.retired_at is null
begin
  delete from resume_version_facts where fact_id = new.id;
end;

-- The version a job's résumé started from. What the version says later doesn't reach the résumé.
alter table resumes add column version_id text references resume_versions (id) on delete set null;

-- A place that was taken out is kept for the résumés that went out with it.
alter table places add column removed_at text;

create trigger places_removed_take_their_facts after update of removed_at on places
when new.removed_at is not null and old.removed_at is null
begin
  update facts set retired_at = new.removed_at where place_id = new.id and retired_at is null;
end;
