# Elder Med Card — Elder Medication & Appointment Card v1.2.0

Large-print view of "what medicine today, when is the next appointment, who to call in an emergency",
with a printable fridge card. Single-file offline web tool: no account, no ads, no tracking,
all data stays on the device and is never uploaded.

> **Important**: reminder/memo only. No medical advice; it cannot check whether a medicine or dose
> is right. Follow your doctor and pharmacist. If unwell or unsure, contact them, or call 999 in an emergency.

## How to use
1. Open `index.html` (double-click; no network needed).
2. Tap "Caregiver settings" and add the elder, medicines (name / dose / time / before-after food /
   which days / note), appointments (date / hospital / doctor / documents to bring), emergency contacts.
3. Tap "Back to large-print view" for the elder: today's list with huge "Taken ✓" buttons,
   appointment countdown, one-tap emergency calling, read-aloud, print A4 / small card.
4. Want a try first? Tap "Try with demo data" (demo data is not medical advice; clear it any time).

## Features
- **Simple mode (elder)**: today only, extra-large text and buttons, tick taken (undoable),
  big appointment countdown, large one-tap call cards, read-aloud, printable fridge card.
- **Advanced mode (caregiver)**: multiple elders, timetable editing (alternate days / chosen weekdays),
  appointments, contacts, 5 schedule templates, medicine library, last-14-days history,
  JSON backup export/import, ICS calendar export.
- **Trilingual**: Traditional Chinese (HK, default) / Simplified Chinese / English, instant switch, remembered.
- **Accessibility**: 3 text sizes, high contrast, reduce motion, keyboard support, aria labels, roomy layout.
- **Privacy**: localStorage only, never uploaded; one-tap clear-all. Sensitive tool — **no ad slots**.

## Honest reminder limits
Web reminders only fire while this page is open and the device is unlocked (notification + sound).
They are **less reliable than a native alarm** and **never notify family automatically** about a missed dose.
For important medicine, also use an alarm clock or pill box, or export the ICS file to the phone calendar.

## Tests
```bash
node tests/run-tests.js
python3 tests/browser_test.py
python3 scripts/automate.py
```
See `產品比較.md` for product comparison / name candidates / platform advice, and `測試報告.md` for the test report.
Status: private pilot, not publicly deployed, no payments. Name/trademark not yet checked.

## License

MIT License — open source, free for anyone to use. See [LICENSE](LICENSE).
- **CareMate two-way import (v1.2.0)**: caregiver backup section imports a CareMate HK backup so medicines need not be retyped; stock counts are not carried over (they go stale), expiry/pharmacy go into the medicine note, allergies and health notes are kept (allergies print on the card). A restore point is saved before importing; import files are capped at 5 MB.
- **Encrypted backup (v1.3.0)**: export a password-protected backup (AES-GCM-256 + PBKDF2) that stays unreadable if the file is taken. The password is never stored or uploaded and cannot be recovered. Type the password before importing an encrypted backup; format is shared with CareMate HK.
- **One-page visit report (v1.1.0)**: in caregiver mode, one tap summarises current medicines, next appointment and the last 14 days of “Taken” taps; copy, download as text, or print for the doctor. Generated on-device, never uploaded, excludes contact phone numbers, and honestly notes taps do not prove doses were taken.
