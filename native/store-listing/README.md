# Termtrail store listing upload pack

Thai is the primary language for both stores. Each UTF-8 `.txt` file contains only the text
for one field, ready to paste. The `apple-` files are for App Store Connect; `play-` files
are for Google Play Console.

- `th/`: Thai fields for both stores.
- `en-US/`: secondary English pack. **Google Play uses en-US. Apple text comes from the
  en-GB (English U.K.) localisation and keeps British spelling; paste the Apple files into
  English (U.K.) in App Store Connect.** The shared folder name does not change that locale.
- The repository's `en-US/apple-review-notes.txt` contains English reviewer instructions,
  not public description text. **This file is excluded from the ZIP.** Enter reviewer credentials
  only in the consoles' secure sign-in fields; none are in this pack.
- `SCREENSHOTS.md` gives the upload order, device sizes and image locations.
  `screenshots-manifest.json` records the current 32 Thai screenshots and two Play listing images.

The source documents are `native/ios/store/APP_STORE.md` and
`native/android/store/LISTING.md`. Edit their tagged fields, then regenerate from the repository
root with `node scripts/export-store-listings.mjs`. Use
`node scripts/export-store-listings.mjs --check` to check that this pack still matches them.
Run `node scripts/export-store-listings.mjs --zip` to produce the self-contained archive
`native/build/termtrail-store-listing-th-primary.zip`, containing public Thai/English text,
current Thai screenshots, the Thai Play feature graphic and Play icon, and these instructions.
The archive excludes reviewer notes, credentials, demo databases and legacy screenshots.
Field limits and listing claims are checked by
`npm run test --workspace server -- --run test/storeListing.test.ts`.

Thai default links: [support](https://termtrail.com/support/),
[privacy](https://termtrail.com/privacy/), and [account deletion](https://termtrail.com/delete-account/).
Each offers English too.

This pack does not submit, publish or release either app. Apple Thai metadata has been saved as
a draft; no store review submission is recorded by this pack. Before using the review notes,
complete and verify the release prerequisites in the Apple source document, including Apple
sign-in, public registration, reviewer access and AI reports.
