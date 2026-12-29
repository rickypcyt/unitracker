# Database

`migrations/` holds the SQL run by hand in the Supabase SQL Editor, in date order. Everything before
`20261229` was recovered from git history as a record: it is already applied, don't run it again.

It is not a full snapshot. Tables and policies created from the dashboard (`tasks`, `study_laps`,
`habits`, `notes`, …) are not here. To version what is really live, including grants, policies and
functions, dump the schema (needs Docker and the database password):

```sh
npx supabase login
npx supabase link --project-ref <project-ref>
npx supabase db dump -f supabase/schema.sql
```
