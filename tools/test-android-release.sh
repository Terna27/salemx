#!/usr/bin/env bash
set -euo pipefail
export RUNNER_TEMP=$(mktemp -d)
trap 'rm -rf "$RUNNER_TEMP"' EXIT
export PATH="$RUNNER_TEMP:$PATH" R2_ACCOUNT_ID=11111111111111111111111111111111 R2_BUCKET_NAME=mock GITHUB_STEP_SUMMARY="$RUNNER_TEMP/log"
cat > "$RUNNER_TEMP/aws" <<'MOCK'
#!/usr/bin/env bash
set -eu
op=$4
key=${6##*/}
if [[ $op == head-object ]]; then
  [[ -f $key ]] || { echo '(404)' >&2; exit 1; }
  cat "$key.meta"
else
  cp app.apk "$key"
  printf '{"Metadata":{"sha256":"%s","build":"%s"}}' "$(cut -d' ' -f3 verified)" "$(cut -d' ' -f2 verified)" > "$key.meta"
fi
MOCK
cat > "$RUNNER_TEMP/curl" <<'MOCK'
#!/usr/bin/env bash
for arg in "$@"; do
  if [[ $arg == https://media.* ]]; then
    if [[ ${CORRUPT:-} ]]; then echo broken > public.apk; else cp "${arg##*/}" public.apk; fi
    exit $?
  fi
done
exit 1
MOCK
chmod +x "$RUNNER_TEMP"/{aws,curl}
stage(){
  echo "$1" > "$RUNNER_TEMP/app.apk"
  echo "1.0.$1 $1 $(sha256sum "$RUNNER_TEMP/app.apk" | cut -d' ' -f1)" > "$RUNNER_TEMP/verified"
}
run(){ bash tools/android-release.sh "$1"; }
stage 8
run publish
stage 9
if CORRUPT=yes run publish; then exit 1; fi
test "$(cat "$RUNNER_TEMP/latest.apk")" = 8
run publish
test "$(cat "$RUNNER_TEMP/latest.apk")" = 9
stage 8
if run publish; then exit 1; fi
run rollback
test "$(cat "$RUNNER_TEMP/latest.apk")" = 8
if APK_URL=https://example.com/app.apk run verify; then exit 1; fi
echo PASS
