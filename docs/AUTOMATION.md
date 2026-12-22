# Automation

Current behaviour (Mode 2, approval then autopublish, is the default):
1. AI Video Studio or Content brain produces content → **waits for approval**.
2. Approving schedules posts with a time; the queue publishes them at that time without a browser open.
3. Duplicate prevention: one job per post target (`publish:<targetId>`), a published target is never sent again,
   an interrupted send is reconciled with the provider before any retry; a video can be approved only once.

4. **Rehearsal:** an approval marked as a rehearsal runs at its time through account, media and network-rule checks and stops before the send. The destination ends as canceled, with the outcome in its text.

Not built yet: Mode 3 full automation, posting-frequency and daily limits, minimum-quality gates for auto-mode,
restricted topics, automatic pause conditions, global Emergency Stop button.
