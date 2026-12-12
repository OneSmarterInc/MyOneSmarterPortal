# Automatic attendance checkout

Open attendance for the current Asia/Kolkata calendar day is checked out at
21:00 IST. Earlier manual checkouts and administrator corrections are preserved.
The checkout becomes Pending, using the existing manager approval process.
Rejected check-ins, missing check-ins, and historical records are not changed.
New employee check-ins are closed from 21:00 until the next IST calendar day.

The backend deployment workflow installs an idempotent, every-minute job in the
deployment user's crontab. It runs even when no browser is open. The server needs
`crontab` and an active `cron` (or `crond`) service; deployment fails visibly if
these are unavailable. No server timezone change is needed. Each run before
21:00 IST does nothing; later runs record exactly 21:00, not the job execution time.
An interrupted job catches up on the next run that same day. If the server is
unavailable for the entire remainder of the day, an administrator must correct
that day's record; the job deliberately does not backfill historical attendance.

Manual execution from `backend`: `.venv/bin/python manage.py auto_checkout`.
Inspect the deployment user's `crontab -l` and `backend/auto-checkout.log` to
verify scheduling and results. Repeated runs never replace an existing checkout
or reset a checkout approval. Manual checkout requests arriving after the cutoff
also record 21:00, so they cannot race the scheduler to record a later time.
