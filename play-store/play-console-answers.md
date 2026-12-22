# Play Console: what to answer

Under **Policy → App content**, Play Console asks a set of questions before your app can be reviewed.
These answers match how the app is built: no internet permission, no accounts, no ads, no SDKs,
and all data kept on the phone. If you change the app later (for example by adding ads, analytics
or cloud sync), these answers must change too.

## Privacy policy

Play requires a public web link to your privacy policy.

1. Open `privacy-policy.html` and replace **YOUR NAME** and **YOUR EMAIL ADDRESS**.
2. Put it online. Any of these works:
   - **GitHub Pages:** in the same GitHub repository, go to **Settings → Pages**, set the source to
     the `main` branch, and your link is
     `https://<your-username>.github.io/<repo-name>/play-store/privacy-policy.html`.
     GitHub Pages on a private repository needs a paid plan, so use a public repository
     (or a separate public one just for the policy).
   - **Google Sites:** create a free site, paste in the text, publish, and use that link.
3. Paste the link into **App content → Privacy policy**.

## Ads

**No**, the app does not contain ads.

## App access

**All functionality is available without any access restrictions.** There is no login.

## Content rating

Fill in the questionnaire with category **All other app types**, and answer **No** to all questions
(no violence, sexual content, profanity, drugs, gambling, user interaction or sharing of location).
This normally gives the lowest rating (e.g. PEGI 3 / Everyone).

## Target audience and content

- Target age groups: **18 and over** only.
- The app is not designed for children, so answer that it does not appeal to children.

## Data safety

- Does your app collect or share any of the required user data types? **No**
- Is all of the user data collected by your app encrypted in transit? Not asked once you answer No.
- Do you provide a way for users to request that their data is deleted? Not required once you answer No.

Why "No" is correct: Google's definition of *collect* means sending data off the device.
This app has no internet permission and keeps the profile, weights and workout progress only in its
on-device storage, so nothing is collected or shared.

## Health apps declaration

Play asks apps with health features to fill in the health apps declaration.

- Select **Activity and fitness** (fitness, workout and weight tracking).
- Do **not** select any medical, clinical or disease-management features.
  The app makes no medical claims and shows a "not medical advice" note.
- The app does not use Health Connect and requests no health permissions.

## Government apps, financial features, news, COVID-19

Answer **No / not applicable** to each.

## Release steps

1. Create the app in Play Console: name *90 Day Transform: Gym Plan*, type **App**, **Free**.
2. Complete the **App content** sections above and the store listing (`store-listing.md`).
3. Upload `app-release.aab` to **Testing → Closed testing**. Accept **Play App Signing** when asked.
4. Add at least 12 testers (their Gmail addresses), share the opt-in link with them, and make sure
   they stay opted in for 14 days in a row.
5. After 14 days, open **Dashboard → Apply for production** and answer the questions about your test.
   Google usually replies within 7 days.
6. Once approved, create a **Production** release with the same (or a newer) bundle.

For every later update: raise `versionCode` in `app/build.gradle.kts` by 1, build a new signed bundle
with the same key, and upload it.
