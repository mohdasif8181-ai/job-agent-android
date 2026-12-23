# Job Agent (Android)

Job Agent is an Android app that helps with job searching. You chat with an AI assistant (Google's Gemini API) to find openings, keep track of the jobs you save or apply to, prepare application material, and fill in application forms. The app is a web interface (HTML, CSS and JavaScript) packaged for Android with [Capacitor](https://capacitorjs.com/). The current version is 1.2.

It is aimed at job seekers, including people applying for jobs in the Gulf. The Gulf essentials checklist covers the UAE, Saudi Arabia, Qatar, Kuwait, Oman and Bahrain, and you can chat in English or Hindi.

## Features

- **AI chat for job search.** Ask for openings by role and country. With web search turned on, the assistant uses Google Search to find live openings and lists links with sources. Its instructions tell it to list only links from search results and not to invent jobs or CV facts.
- **Profile and CV.** Save your name, email, phone, location, current title, years of experience, education, certifications and LinkedIn URL. Paste your CV text, or upload a CV as a PDF (up to 8 MB) or a text file. The app reads the text from the first 15 pages of a PDF. Each field has a Copy button.
- **Job sheet.** Tap a job link in the chat to open a sheet with Apply, Save to tracker, Match score, Tailored CV, Interview prep, and Salary & scam check.
  - *Match score* compares your profile and CV with the job.
  - *Tailored CV* rewrites your CV for the job, using only facts from your CV, and can export it as a PDF.
  - *Interview prep* prepares interview questions and a short company snapshot from web search.
  - *Salary & scam check* runs quick checks on the link itself (for example a Google Form or shortener link, or mentions of fees) and asks Gemini for a salary estimate from public sources.
  - *Apply* writes a cover note if you ask, lets you copy profile fields, and opens the job page in the in-app browser.
- **Job tracker.** Save jobs with a status: Saved, Applied, Interview, Rejected or Offer. Filter by status, add a job by hand, and see which applications are due for follow-up (applied 7 or more days ago).
- **Saved searches.** Save a search and re-run it. The app shows only links it has not seen before as new. Saved searches re-run when you open the app if they were last checked more than 12 hours ago, or when you tap Check.
- **Reminders.** A follow-up notification 7 days after you mark a job as Applied (on by default), and an optional daily 9 AM notification to check saved searches.
- **Gulf essentials checklist.** A general checklist for working in each of the six Gulf countries, with links to official sites. It is general guidance, not legal advice.
- **In-app apply browser with Auto-fill.** Opens the job page inside the app. The Auto-fill button types your profile details and cover note into empty text fields that it can match. It skips forms that contain a password field (login or sign-up forms) and fields that are already filled. It never clicks or submits anything; you check the form and tap Submit yourself. If the site asks for a file upload, it offers the CV PDF you saved.
- **Backup.** Export your profile, tracker, saved searches and checklist progress as a JSON file. "Delete all data" clears everything the app stores on the phone.

## How it works

- The screens are plain HTML, CSS and JavaScript in `app/www/`. Data is kept in the phone's browser storage (`localStorage`, with chat history in `sessionStorage`).
- AI answers come directly from the Gemini API (`generativelanguage.googleapis.com`), using your own API key. If a model is rate-limited or unavailable, the app tries another model. If the free web-search limit is reached, it answers once without live search and labels the reply.
- Markdown answers are rendered with marked and cleaned with DOMPurify. CV PDFs are read with PDF.js, and tailored CVs are exported with jsPDF.
- The native Android code in `app/android/app/src/main/java/in/asif/jobagent/` provides the in-app browser, the Auto-fill script and storage of your CV PDF.

## Gemini API key

No API key is included in this repository. Each user creates their own key at [aistudio.google.com/apikey](https://aistudio.google.com/apikey) and pastes it in **Settings**. Google's free tier has usage limits that can change; see Google's pricing page for current limits.

## Requirements

- An Android phone running Android 7.0 (API 24) or newer.
- To build: Node.js 22 or newer, JDK 21 (the Capacitor Android library compiles for Java 21), and the Android SDK with platform 36. Gradle 8.14.3 is downloaded by the included Gradle wrapper.
- A Gemini API key to use the AI features.

## Build and install

```bash
cd app
npm install
npx cap sync android
cd android
./gradlew assembleDebug
```

The debug APK is written to `app/android/app/build/outputs/apk/debug/app-debug.apk`. Install it with `adb install app-debug.apk`, or copy it to the phone and open it (Android may ask you to allow installs from that source).

For a release build, run `./gradlew assembleRelease`. Release signing reads `app/keys/keystore.properties`. That file and the keystore are not in this repository, and without them the release build fails.

There is no published APK or release on GitHub yet, so you need to build the app yourself.

## Permissions and privacy

The built app asks for these Android permissions (some are added by the Capacitor plugins):

- **Internet:** to call the Gemini API and load job pages.
- **Notifications (POST_NOTIFICATIONS):** for follow-up and daily reminders. Android asks you to allow this.
- **Boot completed, wake lock and exact alarms:** used by the notification plugin to deliver scheduled reminders.

Privacy:

- Your API key, profile, CV, tracker and saved searches are stored on the phone.
- When you use an AI feature, your message, and your profile and CV text when relevant, are sent to Google's Gemini API. Google's terms apply to that data.
- The in-app browser accepts cookies so you can sign in to job sites.
- The app never submits applications, creates accounts, solves captchas or OTPs, or sends messages for you.
- Android backup is enabled in the manifest (`allowBackup="true"`), so app data may be included in Android device backups.

## Project layout

- `app/www/`: web interface source (`index.html`, `app.js`, `style.css`, `checklist.js`) and bundled libraries in `vendor/`
- `app/android/`: Capacitor Android project
- `app/android/app/src/main/java/in/asif/jobagent/`: native code (`JobBrowserPlugin`, `JobBrowserActivity`, `MainActivity`)
- `screenshot*.png`: screenshots of the app

## Status and known limits

- Early version (1.2). There are no automated tests for the app's own code and no CI.
- Auto-fill only fills text fields it can recognise. It cannot reach forms inside cross-origin frames, and it does not fill dropdowns or file inputs. Use the Copy buttons for those.
- Answers without live search can contain outdated or wrong information. Check job links and details yourself.
- Scanned PDFs have no text to extract, so you need to paste the CV text.
- Chat history is kept only for the current app session.

## Contributing and issues

Bug reports and suggestions are welcome. Open an issue at [github.com/mohdasif8181-ai/job-agent-android/issues](https://github.com/mohdasif8181-ai/job-agent-android/issues) with what you did, what happened, and your Android version. Pull requests are welcome too; please describe the change and how you tested it.

## Licence

The app's own code is released under the [MIT License](LICENSE), Copyright (c) 2026 Asif Khan.

It bundles third-party libraries, which keep their own licences:

| Library | File | Licence |
|---|---|---|
| marked 18.3.0 | `app/www/vendor/marked.js` | MIT |
| DOMPurify 3.5.0 | `app/www/vendor/purify.min.js` | Apache-2.0 or MPL-2.0 |
| PDF.js 3.11.174 | `app/www/vendor/pdf.min.js`, `app/www/vendor/pdf.worker.min.js` | Apache-2.0 |
| jsPDF 4.2.1 | `app/www/vendor/jspdf.umd.min.js` | MIT (includes code under MIT and Zlib) |
| Gradle wrapper | `app/android/gradlew`, `gradlew.bat`, `gradle-wrapper.jar` | Apache-2.0 |

Capacitor and the other npm dependencies are listed in `app/package.json` and are under permissive licences (mostly MIT).
