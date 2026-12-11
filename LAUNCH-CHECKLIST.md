# Lumen Connect launch checklist
Do not use real confidential organizational information until access-control testing passes.
- Configure Email/Password Auth, Firestore and authorized GitHub Pages domain in lumen-connect-fffb6. Disable unrestricted Auth signup if provider configuration supports it; membership rules remain mandatory.
- Run source checks and deploy rules and indexes. Confirm all three Firebase SDK CDN modules load.
- Provision one owner, verify email, and grant only actual institutional authority using scripts/authority.cjs. Provision separate test accounts for unrelated staff, department lead/member, voter, reviewer and onboarding learner.
- Verify unauthenticated and nonmember reads/writes are denied. Verify onboarding users cannot access chat, tasks or governance.
- Verify private room isolation, sender integrity, single ballot, deadline enforcement, frozen motion, recipient-scoped instruments and no self-approval.
- Verify department project/task isolation and assignee cannot approve another creator's task unless separately authorized.
- Verify Academy submission immutability, score threshold, onboarding acknowledgment version and suspension revokes access.
- Verify draft records cannot be accessed by ordinary staff, reports cannot self-approve, compliance evidence and verification require distinct accounts.
- Review actual bylaws and operational authority separately. Recorded motion tally is not legally certified automatically.
- Test mobile navigation, modal keyboard access, sign-out, reconnect, pagination, errors and two concurrent clients.
- Establish retention and incident response policies. No sensitive records in GitHub; do not enable attachments.
- Review Firestore usage and quotas; no background push delivery or Functions deployed.
