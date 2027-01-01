-- Jobs and searches in other countries: pay keeps the currency it is in.
--
-- The promise kept here:
--   an amount of pay always has its currency, so two are compared only when it is the same one.
--   Nothing is ever converted
--
-- Until now an amount was kept only in dollars a year, and any other pay only in words.

alter table jobs add column pay_currency text not null default 'USD'
  check (pay_currency glob '[A-Z][A-Z][A-Z]');
alter table searches add column pay_currency text not null default 'USD'
  check (pay_currency glob '[A-Z][A-Z][A-Z]');

-- A job the person wrote down themselves as remote wasn't kept as one.
update jobs set remote = 1
where remote = 0 and board_id is null and public_list is null and instr(lower(place), 'remote') > 0;
