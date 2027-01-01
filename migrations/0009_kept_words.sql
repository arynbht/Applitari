-- What a rule made, and a letter signed with an old name.
--
-- The promises kept here:
--   a résumé one of the person's own rules made can be told from one the person worked on since, so taking
--   it back never takes their work along
--   a letter with the person's old name in it stays behind until they have read it

-- What is on a job's résumé, by fact and in its order.
create view resume_contents as
select r.job_id, json_object(
  'version', r.version_id,
  'lines', json((
    select json_group_array(fact_id) from (
      select fact_id from resume_lines where resume_id = r.id order by position, fact_id
    )
  )),
  'leftOut', json((
    select json_group_array(fact_id) from (
      select fact_id from left_out_lines where resume_id = r.id order by position, fact_id
    )
  ))
) as contents
from resumes r where r.job_id is not null;

-- Those contents as they were when a rule had just made the résumé. Empty for anything else a rule does.
alter table own_rule_acts add column made text check (json_valid(made) and json_type(made) = 'object');

-- Nobody noted them until now. A résumé with a line left out may be the person's work, so it stays theirs.
update own_rule_acts set made = (select contents from resume_contents c where c.job_id = own_rule_acts.job_id)
where did = 'resume' and problem is null and taken_back_at is null
  and not exists (
    select 1 from left_out_lines o join resumes r on r.id = o.resume_id where r.job_id = own_rule_acts.job_id
  );

-- person_change_takes_back takes the yes back too, but it may run after this.
create trigger name_change_reaches_letters after update of name on person
when new.name <> old.name and trim(old.name) <> ''
begin
  update applications set state = 'ready', approved_at = null where state in ('approved', 'filled');
  update letters set left_out = 'fact'
  where instr(text, trim(old.name)) > 0
    and job_id in (select job_id from applications where state = 'ready');
end;
