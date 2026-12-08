# Job Agent (Android app)

An Android job-search assistant app (v1.2). It is a web UI (HTML/CSS/JavaScript) wrapped with [Capacitor](https://capacitorjs.com/) for Android.

## Features
- Chat assistant powered by the **Gemini API**. It uses Google Search grounding on the free-tier model and falls back to other models when a request fails.
- **Check any job** tool
- **My Profile**: education, certifications, LinkedIn URL and CV text/PDF for quick copying
- Saved **Jobs** tracker
- **Reminders** (follow-up reminder 7 days after applying, daily reminder to check saved searches)
- **Gulf essentials checklist**
- In-app apply browser with auto-fill. It never submits an application for you.
- Your data stays on the phone (local storage).

## Gemini API key
No API key is included in this repository. The app asks each user to paste their own free Gemini key (from [aistudio.google.com](https://aistudio.google.com/apikey)) in **Settings**. The key is saved only on the phone.

## Project layout
- `app/www/`: web UI source (`index.html`, `app.js`, `style.css`, `checklist.js`, `vendor/`)
- `app/android/`: Capacitor Android project
- `app/android/app/src/main/java/in/asif/jobagent/`: native code. `JobBrowserPlugin` and `JobBrowserActivity` provide the in-app apply browser with auto-fill.

## Build
```bash
cd app && npm install && npx cap sync android
cd android && ./gradlew assembleRelease
```
Release signing reads `keys/keystore.properties` (relative to the `app/` folder). That file and the keystore are **not** included. Without them the release build is unsigned.

## Screenshots
See `screenshot-jobs.png`, `screenshot-apply.png`, `screenshot-profile.png`, `screenshot-tools.png` and `screenshot-settings.png` (if present in this repository).
