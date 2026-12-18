-- Copyright 2026 Kisaes LLC
-- Licensed under the PolyForm Small Business License 1.0.0.
-- Free for small businesses; see LICENSE for terms.

-- Accounting checks on the walkthrough data (run after each area).
select 'unbalanced transactions', count(*) from (
  select transaction_id from journal_lines group by transaction_id having sum(debit) <> sum(credit)) x
union all
select 'account balance differs from journal', count(*) from accounts a
  left join (select account_id, sum(debit) d, sum(credit) c from journal_lines group by account_id) j on j.account_id = a.id
  where a.balance <> coalesce(j.d,0) - coalesce(j.c,0)
union all
select 'lines with sub-cent amounts', count(*) from journal_lines
  where debit <> round(debit, 2) or credit <> round(credit, 2);
