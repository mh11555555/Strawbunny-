-- Free check-in: her phone saves each answer as a note for him (no AI in between).
grant insert on aspects to authenticated;
create policy "add notes to my checkin" on aspects for insert with check (
  couple_id = my_couple()
  and exists (select 1 from checkins c where c.id = checkin_id and c.user_id = auth.uid())
);
