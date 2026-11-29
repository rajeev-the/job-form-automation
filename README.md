# Browser Screen Job Application Autofiller

An intelligent browser automation tool that connects to your Chrome browser, analyzes job application screens, takes visual screenshots, and automatically fills forms using your details from `profile.json`.

---

## Features

- **Direct Chrome Integration**: Connects directly to your active browser tab via Chrome DevTools Protocol (CDP port 9222) or launches Chrome automatically.
- **Visual & Screen Capture**: Takes a screenshot before and after filling (`./screenshots/screen-before.png` and `./screenshots/screen-after.png`) so you can inspect what the automation saw and did.
- **Intelligent Field Recognition**: Semantically identifies fields regardless of ATS (Greenhouse, Lever, Ashby, Workday, etc.) using label matching, placeholder matching, aria attributes, and DOM context.
- **Framework-Compatible**: Fires native prototype setters and synthetic DOM events (`input`, `change`, `blur`) ensuring React, Vue, and Angular applications update their internal form state.
- **File Upload Handling**: Automatically uploads your resume PDF (`./resume.pdf`).
- **Dropdown & Radio Selection**: Maps Yes/No, work authorization, sponsorship, and demographic selectors accurately.
- **Custom Question Answering**: Matches open-ended questions (e.g., *"Why do you want to work here?"*) against answers in `profile.json`.

---

## Project Structure

```
automation/
├── profile.json        # Your personal details, links, experience, answers
├── fill.js             # Browser controller & autofill runner
├── matcher.js          # Heuristic field recognition engine
├── launch-chrome.sh    # Helper script to launch Chrome with debug port
├── resume.pdf          # Your resume file to upload
├── test-form.html      # Test job application form
└── screenshots/        # Saved before & after screen captures
```

---

## Quick Start Guide

### 1. Configure Your Details
Open [profile.json](file:///Users/rajeevranjan/Programming/automation/profile.json) and replace the placeholder information with your actual details:
- Personal info (name, email, phone, location)
- Profiles (LinkedIn, GitHub, Portfolio)
- Work authorization & sponsorship preferences
- Put your actual PDF resume at [resume.pdf](file:///Users/rajeevranjan/Programming/automation/resume.pdf) (or update the path in `profile.json`)

### 2. Autofill Any Open Job Application in Chrome

**Step A — Start Chrome with Debugging:**
Run this once from your terminal to launch Chrome:
```bash
npm run chrome
```
*(Or run `./launch-chrome.sh`)*

**Step B — Navigate to Any Job Page:**
Open any job application page (Greenhouse, Lever, LinkedIn, etc.) in that Chrome window.

**Step C — Run the Autofiller:**
In your terminal, run:
```bash
npm start
```
The script will:
1. Connect to your active Chrome tab.
2. Capture a screenshot of the screen (`screenshots/screen-before.png`).
3. Scan all fields on the page.
4. Fill all textboxes, select dropdowns, and attach your resume.
5. Capture a post-fill screenshot (`screenshots/screen-after.png`).
6. Display a summary report table in your terminal.

### 3. Test on the Mock Job Form
You can test the entire pipeline anytime by running:
```bash
npm run test-form
```
