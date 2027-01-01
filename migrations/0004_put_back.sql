-- What the person left out of a résumé, kept so it can be put back. Its place on the page stays free:
-- lines get their positions only when a résumé is made.
create table left_out_lines (
  resume_id text not null references resumes (id) on delete cascade,
  fact_id text not null references facts (id) on delete cascade,
  position integer not null check (position > 0),
  text text not null check (length(trim(text)) between 1 and 600),
  primary key (resume_id, fact_id)
) strict;

-- A line put back says what its fact says now, never what it said before.
create trigger facts_change_reaches_left_out after update of text on facts
when new.text <> old.text
begin
  update left_out_lines set text = new.text where fact_id = new.id;
end;

create trigger facts_retired_forget_left_out after update of retired_at on facts
when new.retired_at is not null and old.retired_at is null
begin
  delete from left_out_lines where fact_id = new.id;
end;

-- 1 when Claude wrote the line's words. Words that differ from the fact's and aren't Claude's are the
-- person's own, so a line changed before this was kept counts as theirs.
alter table resume_lines add column worded integer not null default 0 check (worded in (0, 1));

-- A company no longer followed stays for as long as its jobs do: they still close when it takes them
-- down, and its form still finds them.
alter table boards add column unfollowed_at text;
