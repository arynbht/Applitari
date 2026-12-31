-- Several searches in place of one set of rules, and what each morning's look found and left out.
--
-- The promises kept here:
--   a reason a posting doesn't add up is quoted from it, or stands on a date the app was given or saw
--   a date is kept only as a date, and one list's "last updated" never passes for "first posted"
--   every posting looked at has one outcome a day, and "new" needs a job that is really there

create table searches (
  id text primary key,
  name text not null check (length(trim(name)) between 1 and 60),
  -- Words a title has to have one of. Empty means any title.
  titles text not null default '[]' check (json_valid(titles) and json_type(titles) = 'array'),
  -- Words a place has to have one of. Empty, without remote, means anywhere.
  places text not null default '[]' check (json_valid(places) and json_type(places) = 'array'),
  remote integer not null default 0 check (remote in (0, 1)),
  min_pay integer check (min_pay > 0),
  position integer not null
) strict;

-- No places used to mean anywhere, whatever was said about remote jobs, and it still does.
insert into searches (id, name, titles, places, remote, min_pay, position)
select 'first', 'My first search',
  coalesce(value ->> '$.titles', '[]'),
  coalesce(value ->> '$.places', '[]'),
  coalesce(json_array_length(value, '$.places') > 0 and value ->> '$.remote', 0),
  case when value ->> '$.minPay' > 0 then cast(value ->> '$.minPay' as integer) end,
  1
from settings where key = 'rules';

-- Companies never to show hold for every search.
insert into settings (key, value)
select 'never_show', coalesce(value ->> '$.avoid', '[]') from settings where key = 'rules';

delete from settings where key = 'rules';

-- Where a job was found. With a public list, its name. Without one but with a source_id, the
-- company's own page. With neither, the person pasted it.
alter table jobs add column public_list text check (length(trim(public_list)) > 0);
alter table jobs add column remote integer not null default 0 check (remote in (0, 1));
-- Pay in the posting's own terms when it isn't dollars a year, such as "$60 an hour".
alter table jobs add column pay_said text not null default '';
-- Each only when the source gave it.
alter table jobs add column first_posted_at text
  check (first_posted_at glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*');
alter table jobs add column updated_at text
  check (updated_at glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*');
alter table jobs add column closes_at text
  check (closes_at glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]T*');
-- When the app saw it gone from its source, until it is back. Empty for one closed for another reason.
alter table jobs add column left_at text;
-- When a public list last said it was still open.
alter table jobs add column seen_at text;

update jobs set remote = 1 where instr(lower(place), 'remote') > 0;

create unique index jobs_once_on_a_list on jobs (public_list, source_id) where public_list is not null;

create trigger himalayas_gives_no_first_date_insert before insert on jobs
when new.public_list = 'himalayas' and new.first_posted_at is not null
begin
  select raise(abort, 'Himalayas says when a job was updated, not when it was first posted.');
end;
create trigger himalayas_gives_no_first_date_update before update on jobs
when new.public_list = 'himalayas' and new.first_posted_at is not null
begin
  select raise(abort, 'Himalayas says when a job was updated, not when it was first posted.');
end;

-- Each time the app saw a job leave its source and come back.
create table job_returns (
  job_id text not null references jobs (id) on delete cascade,
  at text not null,
  primary key (job_id, at)
) strict;

-- Why a posting doesn't add up. src/domain/doubts.ts finds these by plain rules.
create table doubts (
  job_id text not null references jobs (id) on delete cascade,
  kind text not null check (kind in ('pay', 'chat', 'details', 'old', 'again')),
  quote text not null default '',
  primary key (job_id, kind)
) strict;

create trigger doubts_quote_the_posting before insert on doubts
when new.kind in ('pay', 'chat', 'details') and not exists (
  select 1 from jobs j where j.id = new.job_id and trim(new.quote) <> '' and instr(j.posting, new.quote) > 0
)
begin
  select raise(abort, 'That isn''t in the posting.');
end;

create trigger doubts_know_the_first_date before insert on doubts
when new.kind = 'old' and not exists (
  select 1 from jobs j where j.id = new.job_id and j.first_posted_at is not null
)
begin
  select raise(abort, 'Nobody said when that was first posted.');
end;

create trigger doubts_saw_it_return before insert on doubts
when new.kind = 'again' and not exists (select 1 from job_returns r where r.job_id = new.job_id)
begin
  select raise(abort, 'That posting was never seen to come back.');
end;

create trigger doubts_stay_as_found before update on doubts
begin
  select raise(abort, 'A doubt keeps the words it was found with.');
end;

-- One row for each place looked at on a day: 'boards', the companies followed, or a public list.
create table looks (
  day text not null check (day glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]-[0-9][0-9]'),
  source text not null check (length(trim(source)) > 0),
  at text not null,
  -- The companies looked at, or the job titles asked for.
  asked text not null default '[]' check (json_valid(asked) and json_type(asked) = 'array'),
  problem text,
  -- A list that said it had enough is left alone until then.
  wait_until text,
  primary key (day, source)
) strict;

-- Every posting looked at that day, once, and what became of it. Kept for a week.
create table looked_at (
  day text not null,
  source text not null,
  key text not null,
  company text not null,
  title text not null,
  place text not null default '',
  url text not null default '' check (url = '' or url glob 'https://*'),
  outcome text not null check (outcome in ('new', 'no_fit', 'same', 'seen', 'never')),
  job_id text references jobs (id) on delete set null,
  primary key (day, source, key),
  foreign key (day, source) references looks (day, source) on delete cascade
) strict;

create trigger new_needs_a_job_insert before insert on looked_at
when new.outcome = 'new' and new.job_id is null
begin
  select raise(abort, 'A new job has to be one that was kept.');
end;
create trigger new_needs_a_job_update before update of outcome on looked_at
when new.outcome = 'new' and new.job_id is null
begin
  select raise(abort, 'A new job has to be one that was kept.');
end;

-- What a public list was asked and when, so nothing is asked twice within the hour.
create table list_questions (
  list text not null,
  question text not null,
  asked_at text not null,
  primary key (list, question)
) strict;
