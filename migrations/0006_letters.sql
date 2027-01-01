-- The cover letter of one application.
--
-- The promises kept here:
--   a drafted letter leans on facts the person has, and states no number they don't. The job's title,
--   its company and the person's own name are in every letter and claim nothing
--   a letter belongs to what was approved: it can't change after the yes, and a fact that changes
--   under it takes the yes back
--   words are never thrown away behind the person's back: a letter that doesn't go along is kept

create table letters (
  job_id text primary key references applications (job_id) on delete cascade,
  -- The whole letter, from its greeting to the name under it.
  text text not null check (length(trim(text)) > 0 and length(text) <= 6000),
  -- The facts it leans on. One the person changed keeps those it started from.
  fact_ids text not null default '[]' check (json_valid(fact_ids) and json_type(fact_ids) = 'array'),
  drafted integer not null default 0 check (drafted in (0, 1)),
  -- Why it doesn't go along: the person goes without one, or something it says about them changed.
  left_out text check (left_out in ('you', 'fact'))
) strict;

create trigger approved_letters_hold_insert before insert on letters
when (select state from applications where job_id = new.job_id) <> 'ready'
begin
  select raise(abort, 'You already approved this application.');
end;
create trigger approved_letters_hold_update before update on letters
when (select state from applications where job_id = old.job_id) <> 'ready'
begin
  select raise(abort, 'You already approved this application.');
end;
create trigger approved_letters_hold_delete before delete on letters
when (select state from applications where job_id = old.job_id) <> 'ready'
begin
  select raise(abort, 'You already approved this application.');
end;

create trigger drafted_letters_come_from_facts_insert before insert on letters
when new.drafted and (
  json_array_length(new.fact_ids) = 0
  or exists (
    select 1 from json_each(new.fact_ids) i
    where not exists (select 1 from facts f where f.id = i.value and f.retired_at is null)
  )
  or exists (
    select 1 from json_each(numbers_in((
      select replace(replace(replace(new.text, trim(j.title), ' '), trim(j.company), ' '), trim(p.name), ' ')
      from jobs j, person p where j.id = new.job_id
    ))) n
    where n.value not in (
      select known.value from facts f join json_each(new.fact_ids) i on i.value = f.id, json_each(numbers_in(f.text)) known
    )
  )
)
begin
  select raise(abort, 'That letter says something your facts don''t. Change its words, or have it drafted again.');
end;
-- A letter that is being left out isn't checked, so a fact can always change under it.
create trigger drafted_letters_come_from_facts_update before update on letters
when new.drafted and (new.left_out is null or new.text <> old.text or new.fact_ids <> old.fact_ids) and (
  json_array_length(new.fact_ids) = 0
  or exists (
    select 1 from json_each(new.fact_ids) i
    where not exists (select 1 from facts f where f.id = i.value and f.retired_at is null)
  )
  or exists (
    select 1 from json_each(numbers_in((
      select replace(replace(replace(new.text, trim(j.title), ' '), trim(j.company), ' '), trim(p.name), ' ')
      from jobs j, person p where j.id = new.job_id
    ))) n
    where n.value not in (
      select known.value from facts f join json_each(new.fact_ids) i on i.value = f.id, json_each(numbers_in(f.text)) known
    )
  )
)
begin
  select raise(abort, 'That letter says something your facts don''t. Change its words, or have it drafted again.');
end;

create view letters_leaning_on as
select l.job_id, i.value as fact_id, l.left_out from letters l, json_each(l.fact_ids) i;

-- A fact that changes or goes leaves every letter that hasn't gone out, until the person has read it.
create trigger facts_change_reaches_letters after update of text, retired_at on facts
when new.text <> old.text or (new.retired_at is not null and old.retired_at is null)
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled')
    and job_id in (select job_id from letters_leaning_on where fact_id = new.id and left_out is null);
  update letters set left_out = 'fact'
  where job_id in (select job_id from letters_leaning_on where fact_id = new.id)
    and job_id in (select job_id from applications where state = 'ready');
end;

-- So does a place's old name.
create trigger places_change_reaches_letters after update of name on places
when new.name <> old.name
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled')
    and job_id in (select job_id from letters where left_out is null and instr(text, old.name) > 0);
  update letters set left_out = 'fact'
  where instr(text, old.name) > 0 and job_id in (select job_id from applications where state = 'ready');
end;

-- A skill is what lets a letter name a tool its fact doesn't.
create trigger skills_removed_take_letters_back after delete on fact_skills
begin
  update applications set state = 'ready', approved_at = null
  where state in ('approved', 'filled')
    and job_id in (select job_id from letters_leaning_on where fact_id = old.fact_id and left_out is null);
end;
