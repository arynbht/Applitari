-- What happens after an application goes out: replies, interviews and what each site needs.
--
-- SQLite can't change a check, so applications is made again with every row it had. This runs inside
-- a transaction, where foreign keys can't be turned off, and dropping a table deletes what points to
-- it. So the answers, the only rows that point to applications, are lifted out first and put back.
-- Triggers on other tables, and the view leaning_on, name applications and carry on as they were.
--
-- The promises kept here:
--   an application sent outside the app starts as sent, and can never wait for a yes, have one or be
--   filled in. Anything made here still needs the yes first
--   notes for an interview state only numbers from facts the person has
--   no password: there is nowhere to put one, and an address that carries one is refused

create temp table answers_before as select rowid as at, * from application_answers;
create temp table applications_before as select * from applications;
drop table application_answers;
drop table applications;

create table applications (
  job_id text primary key references jobs (id) on delete cascade,
  state text not null default 'ready'
    check (state in ('ready', 'approved', 'filled', 'sent', 'heard', 'interview', 'offer', 'rejected')),
  resume_id text references resumes (id),
  approved_at text,
  sent_at text,
  -- Sent by the person themselves, so there is no résumé, answer or approval here.
  outside integer not null default 0 check (outside in (0, 1)),
  -- When they first answered, and when they were last heard from.
  answered_at text,
  heard_at text,
  -- When the person stopped waiting for an answer that never came.
  let_go_at text,
  -- What the person wrote over the next step the app works out.
  next_step text not null default '' check (length(next_step) <= 200),
  sign_in_url text not null default '' check (sign_in_url = '' or sign_in_url glob 'https://*'),
  sign_in_as text not null default '' check (length(sign_in_as) <= 200),
  status_url text not null default '' check (status_url = '' or status_url glob 'https://*'),
  contact text not null default '' check (length(contact) <= 300),
  notes text not null default '' check (length(notes) <= 4000),
  check (state = 'ready' or outside = 1 or (approved_at is not null and resume_id is not null)),
  check (state <> 'ready' or approved_at is null),
  check (state in ('ready', 'approved', 'filled') or sent_at is not null),
  check (outside = 0 or (state not in ('ready', 'approved', 'filled') and approved_at is null and resume_id is null)),
  check (state in ('heard', 'interview', 'offer', 'rejected') or (answered_at is null and heard_at is null)),
  check ((answered_at is null) = (heard_at is null) and (heard_at is null or heard_at >= answered_at)),
  check (let_go_at is null or state = 'sent'),
  -- The part before the first slash can't hold "name:password@".
  check (instr(substr(sign_in_url, 9, instr(substr(sign_in_url, 9) || '/', '/')), '@') = 0),
  check (instr(substr(status_url, 9, instr(substr(status_url, 9) || '/', '/')), '@') = 0)
) strict;

-- The résumé as it went out, with the details on top of it. Those can change afterwards, and what was
-- sent can't. One sent before this was kept has none.
alter table resumes add column sent text check (sent is null or (json_valid(sent) and json_type(sent) = 'object'));

-- Version 1 kept the day of a reply only in the history.
insert into applications (job_id, state, resume_id, approved_at, sent_at, answered_at, heard_at)
select a.job_id, a.state, a.resume_id, a.approved_at, a.sent_at, e.first, e.last
from applications_before a
left join (
  select job_id, min(at) as first, max(at) as last from application_events
  where what in ('interview', 'offer', 'rejected') group by job_id
) e on e.job_id = a.job_id and a.state in ('interview', 'offer', 'rejected')
order by a.rowid;

create table application_answers (
  job_id text not null references applications (job_id) on delete cascade,
  key text not null,
  question text not null,
  answer text not null check (length(trim(answer)) > 0),
  fact_ids text not null default '[]' check (json_valid(fact_ids)),
  drafted integer not null default 0 check (drafted in (0, 1)),
  primary key (job_id, key)
) strict;

insert into application_answers (rowid, job_id, key, question, answer, fact_ids, drafted)
select at, job_id, key, question, answer, fact_ids, drafted from answers_before order by at;

drop table answers_before;
drop table applications_before;

create trigger applications_start_ready before insert on applications
when new.state <> 'ready' and not (new.outside = 1 and new.state = 'sent')
begin
  select raise(abort, 'An application starts out waiting for your approval.');
end;

create trigger applications_stay_where_they_were_made before update of outside on applications
when new.outside <> old.outside
begin
  select raise(abort, 'Where an application was sent from can''t change.');
end;

-- After it went out, what they said can be put right, back to nothing heard, without sending it again.
create trigger applications_only_you_approve before update of state on applications
when new.state <> old.state and not (
  (old.state = 'ready' and new.state = 'approved')
  or (old.state = 'approved' and new.state in ('ready', 'filled', 'sent'))
  or (old.state = 'filled' and new.state in ('ready', 'sent'))
  or (
    old.state in ('sent', 'heard', 'interview', 'offer', 'rejected')
    and (new.state in ('heard', 'interview', 'offer', 'rejected') or (new.state = 'sent' and new.sent_at = old.sent_at))
  )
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

-- Interviews ----------------------------------------------------------------------------------

-- Which one is first and which are over follow from the day and time, so neither is stored. The day
-- and time are the ones on the person's own clock.
create table interviews (
  id text primary key,
  job_id text not null references applications (job_id) on delete cascade,
  day text not null check (day is date(day)),
  at text check (at is null or (at glob '[0-2][0-9]:[0-5][0-9]' and at < '24:00')),
  minutes integer check (minutes is null or minutes between 5 and 600),
  how text not null default '' check (how in ('', 'video', 'phone', 'in person')),
  created_at text not null
) strict;

create index interviews_by_job on interviews (job_id, day);

create trigger interviews_follow_an_application before insert on interviews
when (select state from applications where job_id = new.job_id) in ('ready', 'approved', 'filled')
begin
  select raise(abort, 'That application hasn''t gone out yet.');
end;

-- expected: from one ask of the posting. to_ask: for the person to ask them. asked: what they really
-- asked, written down afterwards.
create table interview_questions (
  id text primary key,
  job_id text not null references applications (job_id) on delete cascade,
  kind text not null check (kind in ('expected', 'to_ask', 'asked')),
  ask_id text references asks (id) on delete set null,
  interview_id text references interviews (id) on delete set null,
  question text not null check (length(trim(question)) between 1 and 300),
  written_by text not null check (written_by in ('app', 'claude', 'you')),
  -- Claude's wording, by name, and the facts it leans on. The plan is the person's own words.
  notes text not null default '{}' check (json_valid(notes) and json_type(notes) = 'object'),
  fact_ids text not null default '[]' check (json_valid(fact_ids) and json_type(fact_ids) = 'array'),
  plan text not null default '' check (length(plan) <= 4000),
  said_at text,
  created_at text not null,
  check (kind = 'expected' or (ask_id is null and notes = '{}')),
  check (kind = 'asked' or interview_id is null),
  check (notes = '{}' or json_array_length(fact_ids) > 0)
) strict;

create unique index one_question_for_each_ask on interview_questions (ask_id) where ask_id is not null;
create index interview_questions_by_job on interview_questions (job_id);

create trigger questions_stay_with_their_posting_insert before insert on interview_questions
when (new.ask_id is not null and not exists (select 1 from asks where id = new.ask_id and job_id = new.job_id))
  or (new.interview_id is not null
    and not exists (select 1 from interviews where id = new.interview_id and job_id = new.job_id))
begin
  select raise(abort, 'That question belongs to another job.');
end;
create trigger questions_stay_with_their_posting_update before update of job_id, ask_id, interview_id on interview_questions
when (new.ask_id is not null and not exists (select 1 from asks where id = new.ask_id and job_id = new.job_id))
  or (new.interview_id is not null
    and not exists (select 1 from interviews where id = new.interview_id and job_id = new.job_id))
begin
  select raise(abort, 'That question belongs to another job.');
end;

create trigger notes_come_from_facts_insert before insert on interview_questions
when exists (
  select 1 from json_each(new.fact_ids) i
  where not exists (select 1 from facts f where f.id = i.value and f.retired_at is null)
) or exists (
  select 1 from json_each(new.notes) note
  where note.type <> 'text' or exists (
    select 1 from json_each(numbers_in(note.value)) n
    where n.value not in (
      select known.value from facts f join json_each(new.fact_ids) i on i.value = f.id, json_each(numbers_in(f.text)) known
    )
  )
)
begin
  select raise(abort, 'Those notes say something your facts don''t.');
end;
create trigger notes_come_from_facts_update before update of notes, fact_ids on interview_questions
when exists (
  select 1 from json_each(new.fact_ids) i
  where not exists (select 1 from facts f where f.id = i.value and f.retired_at is null)
) or exists (
  select 1 from json_each(new.notes) note
  where note.type <> 'text' or exists (
    select 1 from json_each(numbers_in(note.value)) n
    where n.value not in (
      select known.value from facts f join json_each(new.fact_ids) i on i.value = f.id, json_each(numbers_in(f.text)) known
    )
  )
)
begin
  select raise(abort, 'Those notes say something your facts don''t.');
end;

-- Notes go with the fact they leaned on. The person's plan and when they said it stay.
create trigger facts_change_reaches_notes after update of text, retired_at on facts
when new.text <> old.text or (new.retired_at is not null and old.retired_at is null)
begin
  update interview_questions set notes = '{}', fact_ids = '[]'
  where exists (select 1 from json_each(fact_ids) i where i.value = new.id);
end;
