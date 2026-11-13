# Live browser suites

These drive the real app in a real browser and check what a user would see: sign-up, uploads and
the identity check, the plan and its locks, the daily challenge, the mock test and AI interview
(including the cheating signals), the profile, the helper, themes, phone widths and account flows.

## Run them

1. Start the backend and the frontend dev server (see the main README). Start the backend with
   `RATE_LIMIT_ENABLED=0`, because the suites sign in more often than the limiter allows.
2. From the `e2e` folder:

```bash
npm install
MY_RESUME_PDF=/path/to/your_resume.pdf \
MY_CERT_IMAGE=/path/to/one_certificate.png \
ACCOUNT_NAME="Your Name As On The Resume" \
node live/run-all.mjs
```

To watch the browser work, add `HEADLESS=false SLOWMO=80`.
If Chrome is not found, set `CHROME_PATH` to its executable.
`APP` (default `http://localhost:5173`) sets the address of the app.
`ONLY=t2,t3` runs just those suites.

## Files

- `MY_RESUME_PDF` and `MY_CERT_IMAGE` are yours. They are not stored in the repository because
  they hold personal details. `ACCOUNT_NAME` must match the name on that resume, because the app only
  counts documents that carry the account holder's name.
- `fixtures/` holds the other-person resume and certificate, and a speech-like recording that
  stands in for a microphone.

## Notes

- Fullscreen is refused in headless Chrome, and the microphone is a recorded file. A real
  microphone, real voice and real camera need a manual check.
- Screenshots of failures are written to `live/shots/`.
