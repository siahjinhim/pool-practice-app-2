# Put the club version online

This guide takes you from the app on your computer to a private club version that 30 to 50 members can use. Allow about an hour. You need a Google account and your GitHub account. Every service below has a free plan, and none of these steps needs a payment card. If a page asks for one, stop, because you are on the wrong plan.

You can stop after any part. Until you finish, the app keeps working on your own device without sign-in.

What you will set up:

| Service | What it does | Free limits (checked 11 December 2026) |
| --- | --- | --- |
| GitHub Pages | Serves the app | 1 GB site, about 100 GB of traffic a month |
| Supabase | Accounts, drills and pictures | 500 MB database, 1 GB of pictures, 5 GB of downloads a month, 50,000 users a month, 2 active projects |
| Google sign-in | Proves who each member is | Free for basic sign-in |

A saved picture is usually well under 0.5 MB, so 1 GB holds a few thousand.

Services change their pages. If a button has moved, look for the words in **bold**. The sources are at the end.

## Part 1: switch on the automatic checks

I could not add this file for you, because the GitHub sign-in on your computer may not change automatic workflows.

1. Open [docs/ci-workflow.yml.txt](ci-workflow.yml.txt) on GitHub and copy all of it.
2. On the repo's front page, choose **Add file**, then **Create new file**.
3. Type this exact name: `.github/workflows/checks.yml`
4. Paste the text and choose **Commit changes**.
5. Open the **Actions** tab. A run called "Checks" starts. A green tick means everything passed.

## Part 2: create the Supabase project

1. Go to [supabase.com](https://supabase.com) and sign in. Signing in with GitHub is easiest.
2. Choose **New project** and stay on the **Free** plan.
3. Name it `pool-practice`. Let Supabase make a database password, and keep it in your password manager. The app never needs it.
4. Pick the region nearest your club and create the project. Wait until it says it is ready.

## Part 3: create the tables and the rules

1. In this repo, open [supabase/migrations/20261211000000_club.sql](../supabase/migrations/20261211000000_club.sql) and copy all of it.
2. In Supabase, open **SQL Editor** and start a new query.
3. Paste the text and press **Run**. Supabase should report success with no rows.

Run it once only. A second run says that a table "already exists", which is harmless.

## Part 4: make yourself the admin

Do this before you sign in for the first time.

1. In the **SQL Editor**, start another new query.
2. Paste this line, with your own Google address in lower case:

   ```sql
   insert into public.invites (email, is_admin) values ('you@gmail.com', true);
   ```

3. Press **Run**.

Type your address only in Supabase. Do not put it in this repo, because the repo is public.

## Part 5: set up Google sign-in

Keep Supabase open in one tab and Google in another.

1. In Supabase, open **Authentication**, then **Providers** (it may be called **Sign In / Providers**), then **Google**. Copy the **Callback URL**. It ends in `/auth/v1/callback`.
2. Go to [console.cloud.google.com](https://console.cloud.google.com) and create a new project called `Pool Practice`. You do not need to start a trial or add billing.
3. Open [Google Auth Platform](https://console.cloud.google.com/auth/overview) and press **Get started**. Fill in the app name `Pool Practice` and your email address. For the audience choose **External**.
4. Open **Clients**, then create a client. For the type choose **Web application**.
5. Under **Authorized JavaScript origins**, add `https://siahjinhim.github.io`
6. Under **Authorized redirect URIs**, paste the callback URL from step 1. It must match exactly.
7. Press **Create**. Copy the **Client ID** and the **Client secret**.
8. Back in Supabase, switch **Google** on, paste both values and save. The secret belongs only here.
9. Still in Supabase, open the **Email** provider and switch it off, so that Google is the only way in.
10. In Google, open **Audience** and press **Publish app**. The app asks only for a name and an email address. Google may still show your app's web address instead of its name until you verify the name, which is optional.

## Part 6: tell Supabase where the app lives

1. In Supabase, open **Authentication**, then **URL Configuration**.
2. Set **Site URL** to `https://siahjinhim.github.io/pool-practice-app-2/`
3. Under **Redirect URLs**, add these two lines:
   - `https://siahjinhim.github.io/pool-practice-app-2/`
   - `http://localhost:5173/` (so that you can also test on your computer)

## Part 7: put the app online

1. In Supabase, press **Connect** at the top. Copy the **project URL** and the **publishable key**. The key starts with `sb_publishable_`.

   Never use a key that starts with `sb_secret_`, or the one called `service_role`. Those open everything. The app refuses to build with one.

2. In this GitHub repo, open **Settings**, then **Pages**. Under **Build and deployment**, set **Source** to **GitHub Actions**.
3. Open **Settings**, then **Secrets and variables**, then **Actions**, then the **Variables** tab. Use **New repository variable** to add these three:

   | Name | Value |
   | --- | --- |
   | `VITE_SUPABASE_URL` | the project URL |
   | `VITE_SUPABASE_PUBLISHABLE_KEY` | the publishable key |
   | `PUT_ONLINE` | `yes` |

4. Open the **Actions** tab, choose the newest "Checks" run and press **Re-run all jobs**. When both jobs have a green tick, the app is at https://siahjinhim.github.io/pool-practice-app-2/

From then on, every change pushed to `main` goes online by itself after the checks pass.

## Part 8: check it

1. Open the app, choose **Club**, then **Sign in with Google**.
2. You should see your name and the word "admin".
3. Press **Copy them into my account** to bring in drills from this device. Drills live separately in each browser and web address, so drills you made on `localhost` need **Export my drills** there and **Import** here first.
4. Sign in with a second Google account that you have not invited. It must say "has no invite yet" and show none of the club's drills.

## Part 9: invite members

1. In the app, open **Club**. Type the member's Google email address and press **Invite**.
2. Send them the app's address yourself. The app does not send email.
3. They open it, choose **Club**, then **Sign in with Google**. They must use the exact address you invited.

Tell members this, which the Club page also says: your backup includes their private drills and pictures, but not their practice history.

To remove someone, press **Remove…** next to their name. They lose access at once. Their drills stay stored, and come back if you invite them again. To erase a person and their drills for good, delete them in Supabase under **Authentication**, then **Users**.

To make another member an admin, run this in the SQL Editor:

```sql
update public.members set is_admin = true where email = 'them@gmail.com';
```

## Keep it running

**Save a backup every month.** The free plan has no automatic backups. On the **Club** page, press **Back up every drill** and keep the file. To restore, use **Import** on the Drills page. The drills arrive as your own private drills, and the file lists the original owners.

**If the app says the club cannot be reached,** Supabase has probably paused the project. It does this to free projects after about a week with very little use, and emails you first. To restart it:

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard).
2. Open the project and press **Resume project**.
3. Wait a few minutes, then reload the app.

Nothing is lost, as long as you restart it within a year. A few visits a day by members is normally enough to prevent it. While it is paused, the shot helper and drills on each device still work.

## Use the club version on your own computer (optional)

1. Copy `.env.example` to a new file called `.env.local`.
2. Fill in the project URL and the publishable key.
3. Run `npm run dev` and open `http://localhost:5173`.

Git ignores `.env.local`, so it stays on your computer.

## Sources

- [Supabase pricing](https://supabase.com/pricing), [project pausing](https://supabase.com/docs/guides/platform/free-project-pausing), [Google sign-in](https://supabase.com/docs/guides/auth/social-login/auth-google), [redirect URLs](https://supabase.com/docs/guides/auth/redirect-urls), [API keys](https://supabase.com/docs/guides/api/api-keys)
- [Google Auth Platform audience](https://support.google.com/cloud/answer/15549945)
- [GitHub Pages limits](https://docs.github.com/en/pages/getting-started-with-github-pages/github-pages-limits), [publishing with Actions](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site)

I wrote these steps from those pages and could not click through them, because that needs your accounts.
