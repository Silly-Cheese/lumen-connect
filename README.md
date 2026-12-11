# Lumen Connect
Private internal workspace for Lumen Foundation. Phase 1 (generations 1–4) establishes identity, mobile-first navigation, initial authorization and read-only directory/department/personnel views. No file attachments, Storage, public registration or actual staff data in Git. All service is unpaid volunteer service.

## Configure
1. Enable Email/Password authentication and create Firestore in project lumen-connect-fffb6. Add silly-cheese.github.io to authorized domains. Configure GitHub Pages from main / root.
2. Run firebase.cmd login, then firebase.cmd deploy --only firestore:rules --project lumen-connect-fffb6. Review rules before deploying; all unspecified paths deny access.
3. Install Node.js and Google Cloud CLI. Run powershell.exe -ExecutionPolicy Bypass -File .\scripts\provision.ps1 -Mode owner with an authorized Google account having Auth and Firestore administration access. Enter account email, display name and new-account password. Existing Auth passwords are preserved; existing memberships are rejected. Verify email through the sign-in screen.
4. Use -Mode staff for initial staff provisioning. No browser account creation. The CLI creates membership and directory records and a provisioning event; source identifies the trusted CLI, not the individual operator. More granular permission, department and appointment management will be added later.

## Security boundaries
Firebase web config is public metadata; no service credentials belong in this repository. The members collection is authoritative, verified active accounts are required for operational reads. Only trusted Admin SDK operations write records. Directory entries deliberately exclude emails and permissions; future staff lifecycle actions must remove inactive directory entries. The app listens to server membership updates and hides workspace on loss of authorization. Authentication does not itself establish membership. Email/password signup is not exposed in the UI; Firebase Auth API signup may still create unprivileged accounts if enabled by provider configuration. Restrict signup in Identity Platform if available.
The source is public; private data must live behind deployed rules. No sensitive data in hashes, URLs or repository. Use separate Firebase project from the public site. No Storage. No FCM or Functions yet.

## Roadmap
Phase 2: channels, realtime messages, DMs, announcements. Phase 3: departments, tasks, projects, meetings. Phase 4: board and executive workflows. Phase 5: personnel lifecycle and Academy. Phase 6: records, reports, compliance, audit and hardening.
Phase 1 does not implement governance, tasks, training, messaging or lifecycle actions; those routes show explicit unavailable states. No real departments or personnel seeded. Live Firebase integration, SDK CDN availability and mobile browser testing must be verified before real data is entered.
