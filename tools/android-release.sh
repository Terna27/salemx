#!/usr/bin/env bash
set -euo pipefail
cd "${RUNNER_TEMP:?}"
fail(){ echo "$*" >&2; exit 1; }
download(){ curl --proto '=https' --proto-redir '=https' -fsSL --retry 2 --max-time 240 --max-filesize 524288000 "$1" -o "$2"; }
digest(){ sha256sum "$1" | cut -d' ' -f1; }
case "$1" in
verify)
  [[ $APK_URL =~ ^https://expo\.dev/artifacts/eas/[a-zA-Z0-9_-]+\.apk$ ]] || fail 'Expected an Expo APK link'
  download "$APK_URL" app.apk
  tools=$(find "$ANDROID_HOME/build-tools" -mindepth 1 -maxdepth 1 -type d | sort -V | tail -1)
  "$tools/apksigner" verify --print-certs app.apk > signer
  # Build Tools 36 prints "Signer #1", 37 prints "V2 Signer:".
  # Require every reported signing digest to match the pinned release key.
  awk -v expected="f1147aa46ec2f15f0cfc3680d9a0c17f5a306a5bc5e2ae8db1f6ef12ea273d98" '
    /certificate SHA-256 digest:/ {
      if ($0 !~ /^(Signer #[0-9]+|V[0-9]+([.][0-9]+)? Signer:) certificate SHA-256 digest: [[:xdigit:]]+$/ ||
          tolower($NF) != expected) bad=1
      seen=1
    }
    END {exit (!seen || bad)}
  ' signer || fail 'Unexpected or unrecognized APK signer'
  "$tools/aapt" dump badging app.apk > info
  grep -q "^package: name='com.salemx.music' " info || fail 'Wrong app ID'
  if grep -q '^application-debuggable' info; then fail 'Debug build rejected'; fi
  code=$(sed -n "1s/.*versionCode='\([0-9]*\)'.*/\1/p" info)
  version=$(sed -n "1s/.*versionName='\([^']*\)'.*/\1/p" info)
  [[ $code =~ ^[1-9][0-9]{0,9}$ && $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || fail 'Invalid version'
  ((code >= 8)) || fail 'Build predates v1.0.4'
  hash=$(digest app.apk)
  if ((code == 8)); then
    [[ $hash == 314e1e64dda5363146dc3083f314eac7f773e6adb30fcfed1348557fb5844606 ]] || fail 'Unexpected build 8'
  fi
  echo "$version $code $hash" > verified
  echo "Verified SalemX $version ($code) SHA256 $hash" | tee -a "$GITHUB_STEP_SUMMARY"
  exit 0 ;;
publish|rollback) ;;
*) fail 'Unknown action' ;;
esac
read -r version code hash < verified
[[ $(digest app.apk) == "$hash" ]] || fail 'File changed after verification'
[[ $R2_ACCOUNT_ID =~ ^[a-fA-F0-9]{32}$ ]] || fail 'Check R2_ACCOUNT_ID'
prefix=${R2_PREFIX:-SalemX Public/mobile}
base=https://media.salemx.com.ng/SalemX%20Public/mobile
export AWS_DEFAULT_REGION=auto AWS_REQUEST_CHECKSUM_CALCULATION=when_required
r2(){ aws --endpoint-url "https://$R2_ACCOUNT_ID.r2.cloudflarestorage.com" s3api "$@" --bucket "${R2_BUCKET_NAME:?}"; }
headkey(){
  if r2 head-object --key "$prefix/$1" --output json > head.json 2>err; then
    jq -er '.Metadata.sha256 + " " + .Metadata.build | select(test("^[0-9a-f]{64} [1-9][0-9]{0,9}$"))' head.json
  elif grep -q '(404)' err; then echo 'missing 0'
  else cat err >&2; exit 1; fi
}
put(){
  r2 put-object --key "$prefix/$1" --body app.apk --content-type application/vnd.android.package-archive \
    --content-disposition "attachment; filename=salemx-$version-$code.apk" --cache-control "$2" \
    --metadata "sha256=$hash,build=$code,version=$version" "${@:3}"
}
check(){
  download "$base/$1" public.apk && [[ $(digest public.apk) == "$hash" ]]
}
current=$(headkey latest.apk)
old=${current##* }
archive="salemx-$version-$code-$hash.apk"
if [[ $1 == publish ]]; then
  ((code > old)) || [[ $current == "$hash $code" ]] || fail 'Use a higher version code'
  existing=$(headkey "$archive")
  if [[ $existing == 'missing 0' ]]; then
    put "$archive" 'public,max-age=31536000,immutable' --if-none-match '*'
  else [[ $existing == "$hash $code" ]] || fail 'Archive conflict'; fi
else
  ((code < old)) || fail 'Rollback requires an older build'
  [[ $(headkey "$archive") == "$hash $code" ]] || fail 'Missing archive'
fi
check "$archive" || fail 'Public archive failed verification. Check R2_PREFIX and public domain. Latest unchanged.'
put latest.apk 'no-store,max-age=0'
check latest.apk || fail 'Latest was written but failed verification. Check CDN cache and restore previous build if needed.'
echo "Published $base/latest.apk ($version build $code)" | tee -a "$GITHUB_STEP_SUMMARY"
