# SalemX Android releases

This workflow publishes signed direct-distribution APKs. It does not build the app or change Google Play. Run it from main after reviewing and merging the patch. The website changes in this patch replace the earlier website-only patch.

## First deployment

1. In GitHub Settings → Environments, create android-production. Restrict deployment to main and enable required reviewers if available. Protect main and review changes to workflow and publishing scripts. The workflow runs only on manual dispatch.
2. Open Actions → Publish SalemX Android → Run workflow. Select main and verify. The default Expo link is v1.0.4 build 8. Verification needs no R2 credentials. Check that the APK installs over the old app and test playback and checkout before publishing.
3. In Cloudflare R2, locate the actual bucket backing media.salemx.com.ng. Confirm the previous APK's exact object key. The default folder is SalemX Public/mobile (literal space, no leading or trailing slash). If different set the environment variable R2_PREFIX to the actual folder. A bucket name and a folder are different. The public path must be https://media.salemx.com.ng/SalemX%20Public/mobile/ . Ensure latest.apk is unused before first publish. Bypass CDN caching for latest.apk. Purge any cached errors for this path.
4. Generate dedicated R2 S3 object read/write credentials scoped to that bucket. In the GitHub environment add four secrets named R2_ACCOUNT_ID, R2_BUCKET_NAME, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY. Use the actual bucket identifier. Never paste credentials into source code, chat or build inputs.
5. Run the same workflow with publish. It verifies the APK signature, signer, package ID, version, debug flag and build 8 checksum, writes a versioned archive and checks its publicly downloaded SHA-256 before updating latest.apk. It then checks latest.apk. A failed final check means latest may already have changed. Inspect caching and restore the last working version if needed.
6. Only after success, set SALEMX_APK_URL on the main Render backend to https://media.salemx.com.ng/SalemX%20Public/mobile/latest.apk and deploy. Preserve the old setting for recovery. Deploy the frontend from main. Test the website button and QR on Android. Check the actual downloaded bytes from Ubuntu with:

```bash
curl -fLsS https://salemx.onrender.com/salemx.apk -o /tmp/salemx-check.apk &&
sha256sum /tmp/salemx-check.apk
```

For build 8 expect 314e1e64dda5363146dc3083f314eac7f773e6adb30fcfed1348557fb5844606.

## Later releases

Increase Android versionCode beyond every published build, use the same signing key, and paste the new production Expo APK URL. Select verify then publish after testing. No further Render edits are needed. Only this workflow should write latest.apk. Keep the versioned objects and original build URLs. Rollback accepts an older Expo URL if its verified archive exists. If Expo expires, restore the known good archived APK by pointing SALEMX_APK_URL to its public URL. This changes future downloads only. Already installed newer versions require a higher-code corrective release. For the first release there is no prior workflow archive. Use a verified previous URL for emergency recovery.

Run bash tools/test-android-release.sh from the repository root for offline storage simulations using bash, jq and GNU coreutils. This does not test actual AWS or Android tooling. The GitHub workflow requires an Ubuntu runner with current AWS CLI v2 and Android SDK build tools.
