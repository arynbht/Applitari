-- Everything Vocatari keeps, in one file on this computer.
--
-- The promises the app makes are kept here, so no screen and no AI answer can break them:
--   a résumé line points to a fact, and can't state a number the fact doesn't
--   a requirement must be quoted from the posting it came from
--   nothing is filled in or sent before a person approved it, and an approval covers
--   exactly what was approved
--   AI work stops at the daily limit
--
-- numbers_in(text) and claims_in(text) are the app's own functions. They return JSON lists. See
-- src/domain/numbers.ts and src-tauri/src/numbers.rs.

create table settings (
  key text primary key,
  value text not null check (json_valid(value))
) strict;

insert into settings (key, value) values
  ('daily_limit', '40'),
  ('rules', '{"titles":[],"places":[],"remote":true,"minPay":null,"avoid":[]}');

create table person (
  id integer primary key check (id = 1),
  name text not null default '',
  headline text not null default '',
  email text not null default '',
  phone text not null default '',
  place text not null default '',
  links text not null default '[]' check (json_valid(links))
) strict;

insert into person (id) values (1);

-- Proof ---------------------------------------------------------------------------------------

create table places (
  id text primary key,
  kind text not null check (kind in ('work', 'project', 'study')),
  name text not null check (length(trim(name)) > 0),
  role text not null default '',
  town text not null default '',
  started text check (started is null or started glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  ended text check (ended is null or ended glob '[0-9][0-9][0-9][0-9]-[0-9][0-9]'),
  created_at text not null
) strict;

create table facts (
  id text primary key,
  place_id text not null references places (id) on delete cascade,
  text text not null check (length(trim(text)) between 1 and 600),
  created_at text not null,
  retired_at text
) strict;

create index facts_by_place on facts (place_id);

create table fact_skills (
  fact_id text not null references facts (id) on delete cascade,
  skill text not null check (length(trim(skill)) between 1 and 60),
  primary key (fact_id, skill)
) strict;

create table proofs (
  id text primary key,
  fact_id text not null references facts (id) on delete cascade,
  kind text not null check (kind in ('link', 'file', 'person')),
  label text not null check (length(trim(label)) > 0),
  url text not null default '',
  opens integer check (opens in (0, 1)),
  created_at text not null,
  check (kind <> 'link' or url glob 'https://*')
) strict;

create index proofs_by_fact on proofs (fact_id);

-- Where a number in a fact comes from, in the person's own words.
create table number_sources (
  fact_id text not null references facts (id) on delete cascade,
  number text not null,
  source text not null check (length(trim(source)) > 2),
  primary key (fact_id, number)
) strict;

-- Proven: something to show for it, and every number explained. Anything else is their word.
create view fact_standing as
select
  f.id as fact_id,
  f.place_id,
  (
    select n.value from json_each(claims_in(f.text)) n
    where not exists (select 1 from number_sources s where s.fact_id = f.id and s.number = n.value)
    order by n.key limit 1
  ) as open_number,
  exists (select 1 from proofs p where p.fact_id = f.id and p.opens is not 0) as has_proof
from facts f
where f.retired_at is null;

-- Jobs ----------------------------------------------------------------------------------------

create table boards (
  id text primary key,
  kind text not null check (kind in ('greenhouse', 'lever', 'ashby')),
  token text not null check (token not glob '*[^A-Za-z0-9._-]*' and length(token) between 1 and 80),
  company text not null check (length(trim(company)) > 0),
  created_at text not null,
  checked_at text,
  problem text,
  unique (kind, token)
) strict;

create table jobs (
  id text primary key,
  board_id text references boards (id) on delete set null,
  source_id text,
  url text not null default '' check (url = '' or url glob 'https://*'),
  company text not null check (length(trim(company)) > 0),
  title text not null check (length(trim(title)) > 0),
  place text not null default '',
  pay_min integer,
  pay_max integer,
  posting text not null check (length(posting) <= 60000),
  found_at text not null,
  read_at text,
  closed_at text,
  skipped_at text,
  unique (board_id, source_id)
) strict;

create table asks (
  id text primary key,
  job_id text not null references jobs (id) on delete cascade,
  position integer not null,
  text text not null check (length(trim(text)) between 1 and 160),
  quote text not null check (length(trim(quote)) > 0),
  skill text not null default '',
  must integer not null default 1 check (must in (0, 1)),
  unique (job_id, position)
) strict;

create trigger asks_quote_the_posting before insert on asks
when not exists (select 1 from jobs j where j.id = new.job_id and instr(j.posting, new.quote) > 0)
begin
  select raise(abort, 'That requirement isn''t in the posting.');
end;

create trigger asks_keep_their_quote before update of quote, job_id on asks
begin
  select raise(abort, 'A requirement keeps the words it was read from.');
end;

create table matches (
  ask_id text primary key references asks (id) on delete cascade,
  fact_id text not null references facts (id) on delete cascade,
  chosen_by text not null check (chosen_by in ('claude', 'you'))
) strict;

create view ask_standing as
select
  a.id as ask_id,
  a.job_id,
  s.fact_id,
  s.open_number,
  case
    when s.fact_id is null then 'gap'
    when s.has_proof and s.open_number is null then 'proven'
    else 'word'
  end as standing
from asks a
left join matches m on m.ask_id = a.id
left join fact_standing s on s.fact_id = m.fact_id;

-- Applying ------------------------------------------------------------------------------------

create table resumes (
  id text primary key,
  job_id text unique references jobs (id) on delete cascade,
  created_at text not null
) strict;

create table resume_lines (
  id text primary key,
  resume_id text not null references resumes (id) on delete cascade,
  fact_id text not null references facts (id),
  position integer not null,
  text text not null check (length(trim(text)) between 1 and 600),
  unique (resume_id, position)
) strict;

create table applications (
  job_id text primary key references jobs (id) on delete cascade,
  state text not null default 'ready'
    check (state in ('ready', 'approved', 'filled', 'sent', 'interview', 'offer', 'rejected')),
  resume_id text references resumes (id),
  approved_at text,
  sent_at text,
  check (state = 'ready' or (approved_at is not null and resume_id is not null)),
  check (state <> 'ready' or approved_at is null),
  check (state in ('ready', 'approved', 'filled') or sent_at is not null)
) strict;

-- What this one application answers, letter included.
create table application_answers (
  job_id text not null references applications (job_id) on delete cascade,
  key text not null,
  question text not null,
  answer text not null check (length(trim(answer)) > 0),
  fact_ids text not null default '[]' check (json_valid(fact_ids)),
  drafted integer not null default 0 check (drafted in (0, 1)),
  primary key (job_id, key)
) strict;

create table application_events (
  id integer primary key,
  job_id text not null references jobs (id) on delete cascade,
  at text not null,
  what text not null
) strict;

-- Answers used on every form. Questions about race, gender, disability, veteran status and the
-- like are never saved: the person answers those on the page.
create table saved_answers (
  key text primary key check (length(trim(key)) > 0),
  question text not null,
  answer text not null check (length(trim(answer)) > 0),
  updated_at text not null
) strict;

create trigger applications_start_ready before insert on applications
when new.state <> 'ready'
begin
  select raise(abort, 'An application starts out waiting for your approval.');
end;

create trigger applications_only_you_approve before update of state on applications
when new.state <> old.state and not (
  (old.state = 'ready' and new.state = 'approved')
  or (old.state = 'approved' and new.state in ('ready', 'filled', 'sent'))
  or (old.state = 'filled' and new.state in ('ready', 'sent'))
  or (old.state in ('sent', 'interview', 'offer', 'rejected') and new.state in ('interview', 'offer', 'rejected'))
)
begin
  select raise(abort, 'Approve it first.');
end;

create trigger applications_keep_history after update of state on applications
when new.state <> old.state
begin
  insert into application_events (job_id, at, what)
  values (new.job_id, strftime('%Y-%m-%dT%H:%M:%fZ', 'now'), new.state);
end;

create trigger applications_keep_resume before update of resume_id on applications
when new.resume_id is not old.resume_id and old.state <> 'ready'
begin
  select raise(abort, 'You approved another résumé.');
end;

create trigger approved_answers_hold_insert before insert on application_answers
when (select state from applications where job_id = new.job_id) <> 'ready'
begin
  select raise(abort, 'You already approved this application.');
end;
create trigger approved_answers_hold_update before update on application_answers
when (select state from applications where job_id = old.job_id) <> 'ready'
begin
  select raise(abort, 'You already approved this application.');
end;
create trigger approved_answers_hold_delete before delete on application_answers
when (select state from applications where job_id = old.job_id) <> 'ready'
begin
  select raise(abort, 'You already approved this application.');
end;

-- A drafted answer can state only the numbers in the facts it names.
create trigger drafts_state_known_numbers_insert before insert on application_answers
when new.drafted and exists (
  select 1 from json_each(numbers_in(new.answer)) n
  where n.value not in (
    select known.value from facts f join json_each(new.fact_ids) i on i.value = f.id, json_each(numbers_in(f.text)) known
  )
)
begin
  select raise(abort, 'That draft states a number none of your facts have.');
end;
create trigger drafts_state_known_numbers_update before update on application_answers
when new.drafted and exists (
  select 1 from json_each(numbers_in(new.answer)) n
  where n.value not in (
    select known.value from facts f join json_each(new.fact_ids) i on i.value = f.id, json_each(numbers_in(f.text)) known
  )
)
begin
  select raise(abort, 'That draft states a number none of your facts have.');
end;

create trigger lines_state_known_numbers_insert before insert on resume_lines
when exists (
  select 1 from json_each(numbers_in(new.text)) n
  where n.value not in (select value from json_each(numbers_in((select text from facts where id = new.fact_id))))
)
begin
  select raise(abort, 'That line states a number its fact doesn''t have.');
end;
create trigger lines_state_known_numbers_update before update of text, fact_id on resume_lines
when exists (
  select 1 from json_each(numbers_in(new.text)) n
  where n.value not in (select value from json_each(numbers_in((select text from facts where id = new.fact_id))))
)
begin
  select raise(abort, 'That line states a number its fact doesn''t have.');
end;

create trigger approved_lines_hold_insert before insert on resume_lines
when exists (select 1 from applications where resume_id = new.resume_id and state <> 'ready')
begin
  select raise(abort, 'You already approved this résumé.');
end;
create trigger approved_lines_hold_update before update on resume_lines
when exists (select 1 from applications where resume_id = old.resume_id and state <> 'ready')
begin
  select raise(abort, 'You already approved this résumé.');
end;
create trigger approved_lines_hold_delete before delete on resume_lines
when exists (select 1 from applications where resume_id = old.resume_id and state <> 'ready')
begin
  select raise(abort, 'You already approved this résumé.');
end;

-- Changing a fact takes back any approval that leaned on it, and puts the fact's own words in
-- every résumé that hasn't gone out. What was sent stays as it was sent.
-- The applications that lean on a fact: through a résumé line (no key), or a drafted answer.
create view leaning_on as
select a.job_id, l.fact_id, null as key
from applications a join resume_lines l on l.resume_id = a.resume_id
union all
select n.job_id, f.value, n.key
from application_answers n, json_each(n.fact_ids) f;

create trigger facts_change_reaches_resumes after update of text on facts
when new.text <> old.text
begin
  delete from number_sources
  where fact_id = new.id and number not in (select value from json_each(claims_in(new.text)));
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled') and job_id in (select job_id from leaning_on where fact_id = new.id);
  update resume_lines set text = new.text
  where fact_id = new.id
    and resume_id not in (select resume_id from applications where state <> 'ready' and resume_id is not null);
  delete from application_answers
  where (job_id, key) in (select job_id, key from leaning_on where fact_id = new.id)
    and job_id in (select job_id from applications where state = 'ready');
end;

-- A fact taken out leaves everything that hasn't been sent.
create trigger facts_retired_leave_resumes after update of retired_at on facts
when new.retired_at is not null and old.retired_at is null
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled') and job_id in (select job_id from leaning_on where fact_id = new.id);
  delete from resume_lines
  where fact_id = new.id
    and resume_id not in (select resume_id from applications where state <> 'ready' and resume_id is not null);
  delete from application_answers
  where (job_id, key) in (select job_id, key from leaning_on where fact_id = new.id)
    and job_id in (select job_id from applications where state = 'ready');
end;

-- The rest of what a résumé says about a place, a fact's skills and the person is read when the file
-- is made, so changing any of it takes back a yes that hasn't gone out.
create trigger places_change_takes_back after update on places
when (new.kind, new.name, new.role, new.town, new.started, new.ended)
  is not (old.kind, old.name, old.role, old.town, old.started, old.ended)
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled')
    and job_id in (select l.job_id from leaning_on l join facts f on f.id = l.fact_id where f.place_id = new.id);
end;

create trigger skills_added_take_back after insert on fact_skills
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled') and job_id in (select job_id from leaning_on where fact_id = new.fact_id);
end;

create trigger skills_removed_take_back after delete on fact_skills
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled') and job_id in (select job_id from leaning_on where fact_id = old.fact_id);
end;

create trigger person_change_takes_back after update on person
when (new.name, new.headline, new.email, new.phone, new.place, new.links)
  is not (old.name, old.headline, old.email, old.phone, old.place, old.links)
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled');
end;

-- Learning ------------------------------------------------------------------------------------

-- Only things that were looked up and found are kept, so checked_at can't be empty.
create table resources (
  id text primary key,
  skill text not null,
  kind text not null check (kind in ('book', 'course', 'reference')),
  title text not null check (length(trim(title)) > 0),
  author text not null default '',
  url text not null check (url glob 'https://*'),
  isbn text not null default '',
  free integer not null default 0 check (free in (0, 1)),
  checked_at text not null,
  unique (skill, url)
) strict;

create table guides (
  skill text primary key,
  project text not null check (length(trim(project)) > 0),
  created_at text not null,
  finished_at text
) strict;

create table guide_steps (
  id text primary key,
  skill text not null references guides (skill) on delete cascade,
  week integer not null check (week between 1 and 12),
  position integer not null,
  kind text not null check (kind in ('read', 'practise', 'make')),
  text text not null check (length(trim(text)) > 0),
  resource_id text references resources (id),
  done_at text
) strict;

create table review_cards (
  id text primary key,
  skill text not null references guides (skill) on delete cascade,
  question text not null,
  answer text not null,
  box integer not null default 0 check (box between 0 and 5),
  due_on text not null
) strict;

-- Claude --------------------------------------------------------------------------------------

-- One row per question asked, written before it is asked.
create table claude_runs (
  id text primary key,
  day text not null,
  started_at text not null,
  purpose text not null,
  model text not null,
  ms integer,
  problem text
) strict;

create index claude_runs_by_day on claude_runs (day);

create trigger claude_runs_stop_at_the_limit before insert on claude_runs
when (select count(*) from claude_runs where day = new.day)
  >= (select cast(value as integer) from settings where key = 'daily_limit')
begin
  select raise(abort, 'Claude has done today''s share. Raise the daily limit in Settings, or carry on tomorrow.');
end;
