# Lumen Connect launch checklist
Do not use real confidential organizational information until access-control testing passes.
- Configure Email/Password Auth, Firestore and authorized GitHub Pages domain in lumen-connect-fffb6. Disable unrestricted Auth signup if provider configuration supports it; membership rules remain mandatory.
- Run source checks, emulator authorization tests, then deploy rules, indexes and Functions. Confirm all three Firebase SDK CDN modules load.
- Provision one owner, verify email, and grant only actual institutional authority using scripts/authority.cjs. Provision separate test accounts for unrelated staff, department lead/member, voter, reviewer and onboarding learner.
- Verify unauthenticated and nonmember reads/writes are denied. Verify onboarding users cannot access chat, tasks or governance.
- Verify private room isolation, sender integrity, single ballot, deadline enforcement, frozen motion, recipient-scoped instruments and no self-approval.
- Verify department project/task isolation and assignee cannot approve another creator's task unless separately authorized.
- Verify Academy submission immutability, score threshold, onboarding acknowledgment version and suspension revokes access.
- Verify draft records cannot be accessed by ordinary staff, reports cannot self-approve, compliance evidence and verification require distinct accounts.
- Review actual bylaws and operational authority separately. Recorded motion tally is not legally certified automatically.
- Test mobile navigation, modal keyboard access, sign-out, reconnect, pagination, errors and two concurrent clients.
- Establish retention and incident response policies. No sensitive records in GitHub; do not enable attachments.
- Review Firestore usage and quotas; no background push delivery. Verify callable Functions and scheduled Academy jobs are deployed and working.

## Connect 2.0 final release gates
- Verify the cumulative release against main; retain existing production records and back up Firestore using authorized project tooling before deployment.
- Verify owner, ordinary staff, onboarding, suspended, unrelated room member, governance voter, executive issuer, Academy manager and grade-only accounts separately.
- Verify a grade-only account cannot self-grade, cancel assignments, edit courses or read private answer keys. Active owners may grade their own submitted assessment with reviewer identity recorded; cannot self-cancel through this exception.
- Verify the Board register is append-only and explicitly authorized; it never grants an office or voting rights.
- Test navigation search, mobile drawer, room switching while sending, draft clearing, linked project selection, receipt tracking, report replacement drafts and stale permission edits.
- Verify bounded result notices, rejected writes, failed queries and reconnect behavior. Inspect browser console on each route.
- Confirm Functions billing, scheduler and required indexes; deploy from the reviewed release using scripts/deploy.ps1.
- Release only after emulator and authenticated staging checks pass. Static source checks are not production certification. If a gate fails, stop deployment and preserve evidence; restore reviewed prior rules/code if necessary without deleting organizational data.


## Release 5.0 — invitation and signed paperwork acceptance
- [ ] Deploy Functions and Firestore rules together; review owner-only packet, template, submission and review rules.
- [ ] Invite a disposable test account with the Director packet. Confirm no administrator-chosen password, no public signup, and expected Firebase password setup email received. Exercise resend, email verification, first-entry routing and sign-out.
- [ ] Verify a second test account cannot read another member's packet, submission or review; an onboarding learner cannot write these records directly or access active-only modules.
- [ ] Confirm conflict selection and details validation, immutable exact wording/version/signature snapshots, consent, duplicate-submit behavior, return followed by a new attempt, archived signatures, owner countersignature and signed record export.
- [ ] Reject self-review and activation before verified identity, approved paperwork, current onboarding-plan receipt and required Academy completion. Recheck CLI activation guard.
- [ ] Approve actual policy/form versions and individual agreement details. Verify independent conflict-review and appointment authority before granting Board permissions. Existing active member rights must not be suspended automatically.
- [ ] Test mobile and desktop UI, email delivery failure recovery and legacy onboarding with no packet. No real invitation until these checks pass.

## Release 5.1 — acceptance checks
- [ ] With separate onboarding and active test accounts, request existing departments, reject duplicate selections and withdraw/re-submit. Verify another member cannot read private request records, write approval or access the onboarding-only catalog beyond its sanitized fields.
- [ ] As owner, approve one requested department and verify the actual department roster, member profile and active directory labels. Confirm onboarding status remains onboarding and no unrelated appointments or permissions change. Reject a stale review after withdrawal or replacement.
- [ ] Test deletion on disposable non-owner accounts only: require recent sign-in, correct typed confirmation and reason; block self/owner deletion and existing department leadership. Verify login is gone, workspace access revoked, directory and membership removed, pending request cancelled, signed and governance records retained, and archived member visible only under the appropriate staff filter. Simulate Auth deletion failure then retry. Review outstanding tasks and legal office separately.

## Release 5.2 — paperless standard packets
- [ ] In a staging environment, confirm no unapproved digital master can be issued; review original starter forms and publish using an actual organization approval reference.
- [ ] Check owner-only publication and direct-write denial, including version history and unauthorized reads. Ensure a second owner cannot overwrite a newer revision using a stale editor.
- [ ] Issue a disposable Director packet. Verify all individual appointment particulars appear exactly in the appropriate forms, with seven forms and the master revision. Make a correction before approval, confirm old exact forms/signatures remain available, and sign the newly issued forms.
- [ ] Complete authorized review with electronic countersignature consent, capacity, effective confirmation date and authority record; verify the completed packet's print/save PDF includes those fields and all disclosures/signatures. Confirm approval does not itself activate the account or establish legal office.
- [ ] Publish a later master revision and verify completed packets retain original text. Test access restrictions, owner access to archived paperwork, popup/printing and mobile layouts. Confirm secure digital retention and backup procedures before issuing real packets.

## Release 5.3 — course deletion
- [ ] In staging, test owner-only deletion of a draft/published modern course and a legacy course; confirm typed confirmation, reason and impact acknowledgment, stale rejection, direct-write denial and retained archive/audit.
- [ ] Delete a disposable course with pending/passed/failed assignments and active/paused/completed/onboarding schedules. Confirm assignment content, submissions, check results, grades and transcripts persist, schedule history remains readable, all linked schedules are disabled, and new/reenabled schedules for deleted courses are rejected.
- [ ] Confirm a concurrent schedule run or creation cannot release a new assignment after course deletion. Confirm standing onboarding requirements and existing training obligations behave as intended. Verify owner-only controls on mobile and desktop.

## Release 5.4 — invitation form guidance
- [ ] Open Digital packet masters independently; verify draft review, cancellation, actual approval reference, authorization, publishing and revision switching. Confirm no individual information is requested there.
- [ ] Verify Invite staff disables submission while the selected master is unapproved, unavailable or being revised. Publish a test master, confirm director particulars appear, and test required-field messages and callable errors in the persistent footer. Confirm a successful invitation and setup-email failure recovery in staging.

## Release 5.5 — owner's own paperwork
- [ ] In staging, assign a published Director or Volunteer packet to an active owner from My paperwork. Confirm owner permissions/status unchanged and access to sign each form in both onboarding and staff account views.
- [ ] Verify a second owner cannot assign/reissue the first owner's packet, self-review is rejected, and an independently authorized second owner can review/countersign a fully signed packet without accessing account or authority controls. Verify correction preserves prior records and an existing approved packet cannot be overwritten.

## Release 5.6 — account paperwork dialog scrolling
- [ ] At desktop and phone viewport sizes, open Account & paperwork for a user with no packet. Select Director, expand the long packet editor, and verify mouse-wheel, keyboard and touch scrolling reaches appointment fields and the assignment button. The title and Close button must remain reachable.
- [ ] Open an assigned packet, review and sign a form, and expand review/reissue forms. Verify the scrolling area expands with content, the body scrolls without clipping and closing the dialog restores the normal page.

## Release 5.7 — distinct owner self-countersignature
- [ ] Test self-countersignature on an active owner with all native forms signed, verifying rejection before all signatures, missing explicit attestations, wrong identity, stale attempt and missing disclosed-conflict handling. Confirm Self-certified status, separate immutable execution record and no membership/access change.
- [ ] Verify the completed full PDF identifies self-certification and does not represent independent review. Ordinary review still prohibits self-review. Verify actual governance authority and any separately required decisions before using real records.

## Release 5.8 — formal print exports
- [ ] Preview a complete Director and Volunteer packet and an individual form; verify brand styling, document index, page headers/footers, pagination, long wording and disclosure flow, complete signature metadata and no content clipping.
- [ ] Print/save as PDF in Chrome and verify every page, including first/last, original wording, review mode, authorization, countersignature, conflict handling and metadata. Test long custom forms and multi-page disclosures; browser margin-box support varies.
- [ ] Export a fully signed pending packet and a historical individual form. Confirm pending/approved/self-certified distinctions and historical reference/attempt, with no current packet wording substituted. Verify readable text export and secure handling.

## Release 5.9 — account creation visibility
- [ ] In staging, reconcile actual Auth identities, staff profiles, missing logins and Auth-only logins; verify exact email lookup and owner-only access, including restricted other-owner details.
- [ ] Invite a test account, verify visible account creation receipt and separate email-request outcome; simulate email failure and report-write failure and confirm the created account persists with a clear recovery path. Verify current email verification/last sign-in and that setup email status is never represented as delivery.
- [ ] Check custom-domain sign-in and password setup email workflow. Confirm Firebase Authentication's application domain/template configuration separately from GitHub Pages. Existing unknown email histories must remain marked unknown.

## Release 6.0 — bulk invitations
- Deploy Functions (including `previewStaffInvites`) before using the updated staff workspace. Verify the owner can open Bulk invite and non-owners cannot call the preview.
- Test with a small authorized non-production batch: pasted spreadsheet data, CSV import, same-email duplicates, existing/orphan login, stale digital master, individually named director forms, distinct seats and opt-in permissions. Confirm preview does not create anything; confirm only ready rows are created.
- Verify requested/failed email status in the reconciliation register, stop-after-current behavior, results CSV, and recovery after interrupted or ambiguous requests. Confirm email delivery independently and do not resend blind.
- Run `node --test scripts/bulk-invite-test.cjs scripts/personnel-workflow-test.cjs` in addition to the source checks. Live Firebase and browser acceptance remain separate.
