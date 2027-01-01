-- SmartRecruiters as a followed company's job board, and whose words a left-out line has.
--
-- The promises kept here:
--   a followed company keeps its jobs, its last look and whether it is followed
--   a line in Claude's words is still Claude's after it was left out and put back
--
-- SQLite can't change a check, so boards is made again with every row it had. Dropping it empties
-- jobs.board_id, so that is lifted out first and put back.

create temp table boards_before as select rowid as at, * from boards;
create temp table jobs_at_boards as select id, board_id from jobs where board_id is not null;
drop table boards;

create table boards (
  id text primary key,
  kind text not null check (kind in ('greenhouse', 'lever', 'ashby', 'smartrecruiters')),
  token text not null check (token not glob '*[^A-Za-z0-9._-]*' and length(token) between 1 and 80),
  company text not null check (length(trim(company)) > 0),
  created_at text not null,
  checked_at text,
  problem text,
  -- A company no longer followed stays for as long as its jobs do.
  unfollowed_at text,
  unique (kind, token)
) strict;

insert into boards (rowid, id, kind, token, company, created_at, checked_at, problem, unfollowed_at)
select at, id, kind, token, company, created_at, checked_at, problem, unfollowed_at from boards_before order by at;

update jobs set board_id = (select b.board_id from jobs_at_boards b where b.id = jobs.id)
where id in (select id from jobs_at_boards);

drop table jobs_at_boards;
drop table boards_before;

-- 1 when Claude wrote the words of a line that was left out, as in resume_lines.
alter table left_out_lines add column worded integer not null default 0 check (worded in (0, 1));
