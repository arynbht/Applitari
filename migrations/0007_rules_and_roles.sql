-- Interviews with a place and an afterwards, the person's own rules, and other kinds of roles.
--
-- The promises kept here:
--   a rule can only do what is on this list: it never approves, fills in or sends anything, and it
--   leaves an application alone once the person said yes to it
--   a rule does one thing to one job once, also after it was taken back
--   what a suggested role asks for points to a fact the person has, or to none, and states no number

-- Who it is with, and where: a place or a number to call, and a link to join.
alter table interviews add column with_whom text not null default '' check (length(with_whom) <= 200);
alter table interviews add column place text not null default '' check (length(place) <= 300);
alter table interviews add column link text not null default ''
  check (link = '' or (link glob 'https://*' and length(link) <= 2000));
-- How the person says it went, and whether a thank-you went out. Empty until they say.
alter table interviews add column went text check (went in ('well', 'unsure', 'badly'));
alter table interviews add column thanked text check (thanked in ('sent', 'no'));

-- Who skipped a job when it wasn't the person, and the reason in their own words.
alter table jobs add column skipped_by text check (skipped_by in ('never_show', 'rule'));
alter table jobs add column skipped_why text not null default '' check (length(skipped_why) <= 200);

create table own_rules (
  id text primary key,
  when_it text not null check (
    when_it in ('new_in_search', 'nothing_missing', 'names_word', 'at_company', 'no_answer', 'waiting')
  ),
  -- A search's id, empty for any of them. Or the word, or the company.
  about text not null default '' check (length(about) <= 120),
  days integer check (days between 1 and 90),
  do_it text not null check (do_it in ('read', 'resume', 'answers', 'first', 'skip', 'follow_up')),
  -- Why it skips, in the person's words.
  reason text not null default '' check (length(reason) <= 200),
  is_on integer not null default 1 check (is_on in (0, 1)),
  created_at text not null,
  check (when_it not in ('names_word', 'at_company') or length(trim(about)) > 0),
  check ((when_it in ('no_answer', 'waiting')) = (days is not null)),
  check ((when_it = 'no_answer') = (do_it = 'follow_up')),
  check (when_it <> 'nothing_missing' or do_it <> 'read'),
  check ((do_it = 'skip') = (length(trim(reason)) > 0))
) strict;

-- What each rule did. A try that failed says why, and is made once more.
create table own_rule_acts (
  rule_id text not null references own_rules (id) on delete cascade,
  job_id text not null references jobs (id) on delete cascade,
  did text not null check (did in ('read', 'resume', 'answers', 'first', 'skip', 'follow_up')),
  at text not null,
  -- The questions it drafted answers to, by key.
  drafted text not null default '[]' check (json_valid(drafted) and json_type(drafted) = 'array'),
  problem text,
  tries integer not null default 1,
  taken_back_at text,
  primary key (rule_id, job_id, did)
) strict;

create index own_rule_acts_by_job on own_rule_acts (job_id);

create trigger own_rules_leave_a_yes_alone before insert on own_rule_acts
when new.did <> 'follow_up'
  and exists (select 1 from applications a where a.job_id = new.job_id and a.state <> 'ready')
begin
  select raise(abort, 'You already said yes to that application, so rules leave it alone.');
end;

-- Kinds of work the person isn't searching for. One they dismissed stays, so it never comes back.
create table other_roles (
  id text primary key,
  -- The name without its case, order or plurals, to know it again.
  key text not null unique check (length(key) > 0),
  name text not null check (length(trim(name)) between 1 and 60),
  -- Words to look for in a title, should it become a search.
  titles text not null default '[]' check (json_valid(titles) and json_type(titles) = 'array'),
  created_at text not null,
  dismissed_at text
) strict;

create table other_role_asks (
  role_id text not null references other_roles (id) on delete cascade,
  position integer not null,
  text text not null check (length(trim(text)) between 1 and 120 and text not glob '*[0-9%]*'),
  skill text not null default '' check (length(skill) <= 60),
  fact_id text references facts (id) on delete set null,
  primary key (role_id, position)
) strict;

create trigger other_role_asks_point_to_facts before insert on other_role_asks
when new.fact_id is not null
  and not exists (select 1 from facts f where f.id = new.fact_id and f.retired_at is null)
begin
  select raise(abort, 'That fact isn''t in your proof.');
end;
