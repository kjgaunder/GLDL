-- GLDL update 10: remove a vote. Paste all of this into Supabase → SQL Editor → New query → Run.
-- Safe to run more than once. It adds one function and changes no existing data.

-- GLDL update 10 (Dec 2026): an official can take a vote off the vote screen for good, even after teams have voted
-- on it (a proposal that was withdrawn, a test item, a vote opened by mistake). The item goes, and so do the record of
-- who voted and what was chosen (both are tied to the item and are deleted with it). The proposal it was made from is
-- left alone. A CLOSED vote can't be removed: its result is final and public. Every removal is written to the log.
create or replace function public.remove_ballot_item(p_item uuid) returns void
language plpgsql security definer set search_path = public, extensions as $$
declare b public.ballot_items; n int;
begin
  perform public.require_official();
  select * into b from public.ballot_items where id = p_item for update;
  if b.id is null then raise exception 'That vote is already gone'; end if;
  if b.status = 'closed' then raise exception 'This vote is closed and its result is final, so it can''t be removed'; end if;
  select count(*) into n from public.ballot_participation where item_id = p_item;
  delete from public.ballot_items where id = p_item; -- ballot_participation and ballot_choices go with it (on delete cascade)
  perform public.log_action('ballot_removed', jsonb_build_object('item', p_item, 'title', b.title, 'status', b.status, 'teams_voted', n, 'proposal', b.proposal_id));
end $$;

revoke all on function public.remove_ballot_item(uuid) from public, anon;
grant execute on function public.remove_ballot_item(uuid) to authenticated;
