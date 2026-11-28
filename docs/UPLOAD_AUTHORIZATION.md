# Image upload authorization

Flyer and preacher-image Server Actions verify access with the API before
uploading anything. A browser cookie alone does not authorize an upload.
Images are uploaded to the API (`POST /api/v1/media`, see API.md §16.8), which
also limits each image purpose to the roles that can use it.

- Flyers use `GET /api/v1/ministry-content` and require explicit
  `canSubmitFlyer: true` plus an existing Media department. The Publicity
  leadership lookup excludes deactivated departments.
- Preacher images use `GET /api/v1/events/:eventId`, which requires an active
  administrator account and an event in that administrator's church.
- Requests use the same bearer token for authorization and final submission,
  with `cache: no-store`. Failed or malformed authorization responses stop
  the action before any image is uploaded.
- The final API mutations still check permissions. Generating a liturgy
  without an image continues to use the protected generation endpoint directly.
- Member profile photos are uploaded with the member's own token, and the
  profile endpoint only accepts a photo that member uploaded.

## Automated checks

Run `pnpm --filter web test --runInBand` for the Server Action regression tests.
API responses are mocked; the tests make no real uploads. They
cover missing cookies, denied sessions/permissions, inaccessible events, API
errors, invalid responses, and authorization before a successful upload.

## Manual verification on a test environment

1. Send a flyer as an authorized Publicity leader with an active Media
   department. Confirm the flyer reaches the Media Hub.
2. Revoke the leadership assignment or deactivate the Publicity department
   while the form is open, then submit. Confirm submission is denied.
3. Upload a preacher image for an event as an administrator. Confirm the
   liturgy is generated with the image.
4. Remove the administrator role or suspend the account while the form is
   open, then submit. Confirm the upload is refused.
5. Test an expired session, an inaccessible event, and an unavailable API.
   Each must stop the upload. Confirm generation without an image still works
   for an authorized administrator.

Uploading and attaching an image are separate requests. Permissions can change
after the initial check; final API authorization continues to reject the
mutation in that case. An image uploaded but never attached stays on disk;
the per-account daily limit bounds how much that can be.
