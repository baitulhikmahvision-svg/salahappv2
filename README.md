# Baitul Hikmah

School desk for Baitul Hikmah branches. Students log salah, read messages from their branch admin, download books, see the 2027 calendar, and check their own attendance. A branch admin manages the students of one branch. The super admin creates branches and branch admins, uploads books, and can work in any branch.

The first visit creates the super admin account. On the published app, that first setup also asks for the setup code stored as `SETUP_SECRET`. If an older president password is already stored, that password is required once, then a username and password replace it. Students who still have only a personal code need the super admin to give them a username before they can sign in.

Prayer times are for Al Khuwair (23.585 N, 58.405 E): Fajr 18°, Isha 17°, Asr Shafi. Each branch can shift those times by a few minutes. While the page is open, a student can turn on a reminder at each prayer and again 30 minutes later if it is still not logged.

Books are PDF files kept in the database. Only the super admin can upload or remove them. A PDF can be up to 350 MB. The upload form shows the file size, upload progress, a confirmation when the book is saved, and an error if the file is rejected.

## Run locally

```bash
npm install
npm run dev
```

Open the app on port 3847. Accounts and records stay in a local database folder named `.pglite`, which is not committed. Local first setup does not ask for a setup code unless `SETUP_SECRET` is set.

When the app is published, it uses its own Postgres database instead.
