# Device testing checklist

Run through this list on the deployed HTTPS site before a release. Unit tests cover the timing, streak and storage logic. This list covers what only a real device can show.

## Safari on iPhone (in the browser)

- [ ] Home loads, the layout respects the notch and home indicator, and nothing is hidden under the status bar.
- [ ] **Start session** begins the preparation countdown with one tap, and the countdown ticks are audible.
- [ ] Interval cues play: session start, active, rest, and the breathing glides.
- [ ] The silent switch mutes the cues and the app keeps working.
- [ ] The ring colour and the label change for each interval type. The ring expands on Inhale and contracts on Exhale.
- [ ] Pause, resume, skip and restart behave as expected. Stop asks for confirmation.
- [ ] The screen doesn't auto-lock during a running session (iOS 16.4+), and auto-lock works again after pausing.
- [ ] Switching to another app during a session pauses it with "Paused while the app was in the background". Returning and tapping resume continues from the same point.
- [ ] Locking the screen during a session: on unlock, the session is paused, not jumped ahead or completed.
- [ ] Completing a session shows the completion screen. Home then shows "Done today" and the streak updates.
- [ ] A second session on the same day doesn't change the streak.
- [ ] Settings: volume preview plays, and the Vibration row shows "Not supported on this device".
- [ ] Reduce Motion (iOS Settings → Accessibility → Motion) stops the breathing animation, and the in-app toggle does the same.
- [ ] VoiceOver announces phase changes and completion, not every second, and every button has a label.

## Installed web app (Add to Home Screen)

- [ ] Share → Add to Home Screen shows the name "Reset" and the ring icon.
- [ ] The app launches standalone (no Safari UI) with a dark status bar and no white flash.
- [ ] Airplane mode: the app launches and a full session runs offline.
- [ ] The wake lock holds during a session (iOS 18.4+).
- [ ] Export data opens the share sheet. Saving to Files produces a JSON backup.
- [ ] Import data from Files restores history, settings and routine after the confirmation.
- [ ] After a new deploy, the "New version available" pill appears on Home (it may take a relaunch). It never appears or reloads during a session.
- [ ] Data survives closing and reopening the app.

## Android (Chrome)

- [ ] The install prompt works, and the maskable icon looks right in the launcher.
- [ ] Vibration pulses at interval changes and can be turned off.
- [ ] Wake lock, offline use and update behaviour match the iOS items above.

## Desktop (Chrome, Firefox, Safari)

- [ ] Keyboard: Tab reaches every control with a visible focus ring. Space pauses or resumes, and Escape opens the stop confirmation.
- [ ] Export downloads a JSON file, and import accepts it.
- [ ] Hiding the tab pauses the session.
