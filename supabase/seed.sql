-- GLDL seed: 10 teams and 11 owner spots. Owners claim their spot themselves with the league code
-- (see supabase/migrations/20261219000002_join_code.sql); the placeholder emails are replaced when they do.
insert into public.teams (id, name, division) values
  ('kyle-gaunder', 'Kyle Gaunder', 1), ('alex-warman', 'Alex Warman', 1), ('lucas-meyer', 'Lucas Meyer', 1),
  ('colin-brushwyler', 'Colin Brushwyler', 1), ('john-baird', 'John Baird', 1),
  ('ryan-gaunder', 'Ryan Gaunder', 2), ('jake-taylor', 'Jake Taylor', 2), ('kyle-krager', 'Kyle Krager', 2),
  ('creighton-lee', 'Creighton Lee', 2), ('curtis-josiah', 'Curtis Elliot & Josiah Goff', 2)
on conflict (id) do nothing;

insert into public.members (email, person_id, display_name, team_id, official_rank) values
  ('ryan-gaunder@invite.gldl.invalid', 'ryan-gaunder', 'Ryan Gaunder', 'ryan-gaunder', 1),
  ('alex-warman@invite.gldl.invalid', 'alex-warman', 'Alex Warman', 'alex-warman', 2),
  ('kyle-gaunder@invite.gldl.invalid', 'kyle-gaunder', 'Kyle Gaunder', 'kyle-gaunder', 3),
  ('lucas-meyer@invite.gldl.invalid', 'lucas-meyer', 'Lucas Meyer', 'lucas-meyer', null),
  ('colin-brushwyler@invite.gldl.invalid', 'colin-brushwyler', 'Colin Brushwyler', 'colin-brushwyler', null),
  ('john-baird@invite.gldl.invalid', 'john-baird', 'John Baird', 'john-baird', null),
  ('jake-taylor@invite.gldl.invalid', 'jake-taylor', 'Jake Taylor', 'jake-taylor', null),
  ('kyle-krager@invite.gldl.invalid', 'kyle-krager', 'Kyle Krager', 'kyle-krager', null),
  ('creighton-lee@invite.gldl.invalid', 'creighton-lee', 'Creighton Lee', 'creighton-lee', null),
  ('curtis-elliot@invite.gldl.invalid', 'curtis-elliot', 'Curtis Elliot', 'curtis-josiah', null),
  ('josiah-goff@invite.gldl.invalid', 'josiah-goff', 'Josiah Goff', 'curtis-josiah', null)
on conflict (person_id) do nothing;
