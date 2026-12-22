# 90 Day Transform: Android app, ready for Google Play

A beginner gym plan app. The page lives in `app/src/main/assets/index.html` and runs in a
full-screen WebView. Each user sets up their own profile, and everything stays on the phone.

- Targets Android 16 (API 36), as Google Play requires for new apps; runs on Android 8.0+
- Builds a signed **App Bundle (.aab)** for Play, plus a test APK for your own phone
- No internet permission, no ads, no tracking, no third-party libraries
- Package name: `com.transform.ninetyday` (permanent once the app is published on Play)

Everything for the Play Console is in `play-store/`:

| File | What it is |
|---|---|
| `play-console-answers.md` | Answers for every App content question, plus the release steps |
| `store-listing.md` | App name, short and full description, category |
| `privacy-policy.html` | Privacy policy to put online (fill in your name and email first) |
| `graphics/` | Store icon, feature graphic and four phone screenshots |

---

## 1. Create your signing key (once)

Google Play needs every upload signed with *your* key, called the upload key.
**Back up the key file and passwords somewhere safe.** If you lose them, you'll have to ask
Google support to reset your upload key before you can publish updates.

**In Android Studio:** open this folder, then **Build → Generate Signed App Bundle or APK →
Android App Bundle → Next → Create new…** Save the file as `upload-key.jks` in this folder and
choose a password and the alias `upload`.

**Or in a terminal** (Java installed):

```
keytool -genkeypair -v -keystore upload-key.jks -alias upload -keyalg RSA -keysize 2048 -validity 10000
```

Then create a file called `keystore.properties` next to `settings.gradle.kts`:

```
storeFile=upload-key.jks
storePassword=YOUR_PASSWORD
keyAlias=upload
keyPassword=YOUR_PASSWORD
```

Both files are listed in `.gitignore`, so they won't be uploaded to GitHub by accident.

## 2. Build the App Bundle

### Option A: Android Studio
After step 1, run **Build → Generate Signed App Bundle or APK → Android App Bundle**, choose your key and
the **release** build. Or, from a terminal: `./gradlew bundleRelease`.
The file is `app/build/outputs/bundle/release/app-release.aab`.

### Option B: GitHub, nothing to install
1. Create a GitHub repository and upload this folder, including the hidden `.github` folder.
   Do **not** upload `upload-key.jks` or `keystore.properties`.
2. In the repository go to **Settings → Secrets and variables → Actions → New repository secret**
   and add these four:

   | Secret name | Value |
   |---|---|
   | `ANDROID_KEYSTORE_BASE64` | The key file as text. On Mac/Linux run `base64 -i upload-key.jks`; on Windows PowerShell run `[Convert]::ToBase64String([IO.File]::ReadAllBytes("upload-key.jks"))`. Paste the whole output. |
   | `ANDROID_KEYSTORE_PASSWORD` | Your key store password |
   | `ANDROID_KEY_ALIAS` | `upload` |
   | `ANDROID_KEY_PASSWORD` | Your key password |

3. Open the **Actions** tab, choose **Build app → Run workflow**. After about 3–5 minutes, download
   **google-play-bundle** (your `.aab`) and **test-apk** (for your phone) from the run's *Artifacts*.
   Without the secrets, only the test APK is built.

## 3. Publish on Google Play

Follow `play-store/play-console-answers.md`. In short: create a developer account (one-time fee),
fill in the App content forms and store listing, upload the `.aab` to a **closed test**, keep at least
12 testers opted in for 14 days, then apply for production.

## Updating the app later

1. Edit `app/src/main/assets/index.html` (or anything else).
2. In `app/build.gradle.kts` raise `versionCode` by 1 (1 → 2 → 3 …) and update `versionName` (e.g. "1.1").
3. Build a new bundle with the **same** key and upload it as a new release.

User data is saved by storage key name (`profile`, `weightHistory`, `currentDay`, and so on).
Keep those names when you change the page, or people's saved progress won't load after the update.

## Testing on your phone

Install the test APK (from GitHub's **test-apk**, or **Build → Build APK(s)** in Android Studio).
Copy it to the phone, tap it, allow installs from that app, and choose **Install anyway** if Play
Protect warns. The test APK uses a debug key. Uninstall it before installing the Play version,
because Android won't update an app signed with a different key.
