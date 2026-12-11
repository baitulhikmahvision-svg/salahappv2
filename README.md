# Salah Tracker

Daily salah tracker for Baitul Hikmah, Al Khuwair branch.

A student picks their name, enters a personal code, and logs each prayer as Jamaah, Individual, Qaza, or Missed. The president uses one password to see the branch, add students, and shift prayer times by a few minutes so they match the Oman Awqaf timetable.

Prayer times are for Al Khuwair (23.585 N, 58.405 E): Fajr 18°, Isha 17°, Asr Shafi. While the page is open, the student can turn on a reminder at each prayer and again 30 minutes later if it is still not logged.

## Run locally

```bash
npm install
npm run dev
```

Open the app on port 3847. The first visit asks for the president password. Student names and logs stay in a local database folder named `.pglite`, which is not committed.

When the app is published, it uses its own Postgres database instead.
