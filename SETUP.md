# Put Daybook on your iPhone (iPhone only, free)

`Daybook-PWA.zip` holds the finished app: 10 files. It needs a free web address before Safari can install it. GitHub Pages hosts it for free over HTTPS.

## Option A: I upload it for you (easiest)
1. In Safari, go to **github.com** and sign up (free).
2. Tap **+** › **New repository**. Name it **daybook**, choose **Public**, tick **Add a README file**, then tap **Create repository**.
3. In the Claude app, connect GitHub (Settings › Connectors › GitHub), then tell me: *"repo is <your-username>/daybook"*.
   I'll upload the files, turn on Pages, and open the live link to check it works before I send it to you.

## Option B: Upload it yourself (about 10 minutes)
1. Do steps 1–2 above.
2. Save `Daybook-PWA.zip` to **Files**, then tap it once to unzip it.
3. In your repo, tap **Add file** › **Upload files** › **choose your files**. Select all 10 files inside the unzipped folder (not the folder itself). Tap **Commit changes**.
4. Open **Settings** › **Pages**. Under *Branch*, choose **main** and **/ (root)**, then tap **Save**.
5. Wait 1–2 minutes. Your app is at **https://YOUR-USERNAME.github.io/daybook/**.

## Install it
1. Open your link in **Safari**.
2. Tap **Share** › **Add to Home Screen** › **Add**. The calendar icon appears on your Home Screen.
3. Open Daybook **from that icon**, not from Safari.
4. Go to Settings (gear) › **Reminders** › **Turn on notifications** › **Allow**.

## Reminders while Daybook is closed (optional, free)
iPhone web apps can't schedule their own notifications. Two ways to get alerts:
- **Already done:** your 6 daily reminders are in the iPhone **Reminders** app (7:00, 7:15, 7:30, 8:00, 9:00 PM, 9:30 PM). They alert even with everything closed.
- **Daybook's own push reminders:** set up a free Cloudflare Worker. Daybook › Settings › Reminders › *Set up your free reminder server* has 8 steps and a **Copy server code** button. Then paste the worker's address and tap **Connect** › **Send a test notification**.

## Your data
- Everything is saved on your iPhone (IndexedDB) and works offline. No account is needed.
- It isn't synced between devices. Use Settings › **Export backup** now and then and save the file to iCloud Drive. Use **Restore from backup** on any device.
- If you delete the Home Screen icon, iPhone deletes Daybook's data too. Export a backup first.
- Daybook also keeps automatic backups on the phone: one per day (last 7) plus your data from before the 1.2 upgrade. Settings › Backup › **Restore an automatic backup**. They live inside the app, so an exported file is still your safest copy.
- History (habits and water) is kept forever.

## Appearance (Settings › Appearance)
- Light, Dark or Automatic; accent and background colors (presets or any color); card style, corners, density; five fonts, text size, heading size, weight and bold headings.
- Changes show in the preview first. Tap **Apply** to update the whole app. Save any look as your own theme.
- Motion: Full, Reduced or Off. If iPhone's **Reduce Motion** is on, Daybook keeps motion reduced.

## Changing the Home Screen icon
iOS reads a web app's icon once, when you add it. It can't be changed afterwards. To switch to a themed icon:
1. Export a backup.
2. In Settings › Appearance › Home Screen icon, pick an icon and copy its install link (for example `https://gammer3000.github.io/Daybook/?icon=forest`).
3. Paste it into Safari, then Share › Add to Home Screen.
4. Open the new icon and restore your backup, then delete the old icon.

## What a web app can't do (compared with a native app)
- **Icon:** can't change after install (see above). No dark or tinted icon variants.
- **Notifications:** no **Mark as done** or **Snooze** buttons on the notification. Tapping one opens Daybook.
- **No widgets:** iPhone doesn't allow widgets for web apps.
- **Daybook push reminders need the free server above.** Without it, Daybook can only notify you while it's open.
- **iCloud sync:** not available. Use backups instead.
