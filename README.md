# Baitul Hikmah Salah Tracker (Al Khuwair Branch)

Students pick their name, enter their personal code, and log each prayer as
Jamaah / Individual / Qaza / Missed. The President signs in with one password and sees everyone.
Phones get a notification at every Muscat prayer time (and a nudge 30 min later if not logged).
Data is stored in Supabase. The app runs on Netlify.

## Setup order
1. Supabase  -> create project, run `supabase-setup.sql`, copy 2 values
2. GitHub    -> upload this folder
3. Netlify   -> import the repo, add 7 environment variables, deploy
4. Share the link + each student's code (President -> Students tab)

## Environment variables (Netlify -> Site configuration -> Environment variables)
SUPABASE_URL, SUPABASE_SERVICE_KEY   (from Supabase)
TOKEN_SECRET, ADMIN_PASSWORD, VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT   (see PRIVATE-netlify-keys.txt)

IMPORTANT: never change TOKEN_SECRET afterwards - it generates every student's code.
The Supabase SERVICE key is secret: only ever paste it into Netlify, never share it.

## Prayer times
Calculated for Al Khuwair (Fajr 18 deg, Isha 17 deg). President -> Settings: add/subtract minutes per prayer
to match the official Oman Awqaf timetable. Reminders follow it.

## Adding a student later
Add the name at the END of the list in netlify/functions/lib/roster.mjs and redeploy. Never reorder.
