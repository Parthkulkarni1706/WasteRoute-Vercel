# Feature verification

The packaged npm test command runs three automated groups. The browser and MongoDB checks were performed separately during development. Tests use isolated data. No example accounts ship in the running site.

| Area | Checks that passed |
|---|---|
| Access | Interactive first-admin creation, incorrect password, all six wrong-portal combinations, unverified citizen rejection, single-use driver invitation, password reset and change, logout and deactivation |
| Portal separation | Admin, Driver and Citizen in three tabs of the same Chromium profile. Signing out of Citizen preserved both staff sessions |
| Citizen | Registration, verification, address-only reporting with no public bins, public bin reporting, status update, feedback, reopening, rejection and profile edit |
| Admin | Add a point, retire an unused point, add vehicles, invite drivers, verify and reject reports, preview, assign, cancel, check maintenance and resource conflicts |
| Driver | Restricted assignment visibility, cross-driver denial, start, before and after uploads, collection, blocked stop and history |
| Planning | Score cap, only verified complaints, tier ordering, nearest neighbour and volume capacity |
| Reporting | Collection cleared linked reports. Analytics CSV downloaded and contained the test location |
| Storage and mail | Local JSON runs and a separate MongoDB run with a local TLS SMTP receiver. The latter exercised generated OTPs and driver invitations |

The address-only test verifies private stop visibility, manual stop selection, automatic retirement, proof, reopening and reassignment to an existing public bin. The browser walkthrough covers the three roles in one session with a 390-pixel citizen and driver viewport.

## External checks

The local Chromium run used a narrow viewport for the driver and blocked external map requests to exercise the fallback. Live street tiles, public OSRM availability, real device GPS, camera capture, external navigation and delivery to a public mailbox depend on the deployment. Test these on the target device before a live demonstration. The application is a portfolio project, not a production municipal service.

## Interactive edition
Browser checks include continuing a report draft, truck capacity calculations, opening a report from search and updates, and filtering by report status. Automated tests use isolated temporary data. Email checks used a local SMTP test receiver in development. Configure your own provider for delivery.

## Staff access update

A fresh installation was checked in Chromium using a local TLS SMTP receiver. The browser rejected a different mailbox and an incorrect code, created the first admin from email, and hid registration afterwards. The HTTP tests reject repeat registration. The driver used the activation form, the admin preselected the driver from the people list, and the assigned stop was completed from My tasks. No personal email was sent. This run used local storage.

## Phone and hosting update

The LAN address and origin checks were tested using simulated network settings. Chromium covered the three portals, phone-sized screens, file uploads and the collection workflow with local TLS test mail. Hosted-mode simulation checked HTTPS origin, secure cookies, first-admin sign-up, health and persistence across a restart. A real Wi-Fi phone, live Render deployment, public email delivery and live Atlas were not tested in this run.

## Vercel edition

Hosted-mode testing used a local HTTPS wrapper around api/gateway.js, a real local MongoDB process, test TLS SMTP receiver and Chromium mobile viewports. The workflow exercised admin creation, invitations, citizen reporting, driver collection, private photo retrieval, feedback, reopening and CSV export. Separate checks covered restarting between admin code delivery and verification, and rejecting conflicting database writes. Live Vercel routing, Atlas network access, physical phones and Gmail delivery require your own deployment.
