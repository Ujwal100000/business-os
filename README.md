# Business OS

Multi tenant operating dashboard for small businesses. Static front end, Supabase for auth and data.

## Stack

- Front end: plain HTML, CSS and JavaScript, no build step. Served by Vercel.
- Auth: Supabase Auth, email and password.
- Database: Supabase Postgres with row level security on every table.
- Deploy: Vercel, static.

## Files

- `index.html` marketing site and pricing
- `login.html` sign in and sign up
- `app.html` dashboard shell
- `app.js` dashboard logic and data access
- `config.js` Supabase URL and publishable key
- `styles.css` design system
- `schema.sql` database schema, policies and helper functions

## Data model

Tables `workspaces`, `memberships`, `metrics`, `sites`, `tasks`. Every table carries `workspace_id` and is protected by row level security through `is_member(workspace_id)`, so a signed in user can only read rows from a workspace they belong to. Workspaces are created through the `create_workspace(name)` function, which creates the workspace and the owner membership in one transaction.

## Local setup

Open `index.html` in a browser. No build required. For auth redirects to work locally, add your local origin to the Supabase auth allow list.

## Ownership

An Agiele product. Contact clientsuccess@agiele.com.
