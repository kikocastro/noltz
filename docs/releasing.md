# Releasing

A tag such as `v0.2.0` on `main` makes `.github/workflows/release.yml` check, build, sign and notarise Noltz, and put a zip in a draft release. Nothing is public until you publish the draft.

## Once: secrets

You need a paid Apple Developer Program membership. Add these under Settings → Secrets and variables → Actions:

| Secret | What it is |
|---|---|
| `MACOS_CERTIFICATE_P12` | A **Developer ID Application** certificate with its private key, exported from Keychain Access as `.p12`, in base64 |
| `MACOS_CERTIFICATE_PASSWORD` | The password you gave that export |
| `NOTARY_KEY_P8` | The text of an App Store Connect **team** API key (`AuthKey_….p8`) with the Developer role |
| `NOTARY_KEY_ID` | The ID of that key |
| `NOTARY_ISSUER_ID` | The issuer ID shown above the list of keys |

1. Make the certificate at developer.apple.com → Certificates (only the account holder can), open it so that it lands in your keychain, and export it with its key.
2. Make the key at appstoreconnect.apple.com → Users and Access → Integrations → App Store Connect API. It can be downloaded only once.
3. From a terminal in this repository, `gh` asks for the values that are not files:

```sh
base64 -i certificate.p12 | gh secret set MACOS_CERTIFICATE_P12
gh secret set MACOS_CERTIFICATE_PASSWORD
gh secret set NOTARY_KEY_P8 < AuthKey_XXXXXXXXXX.p8
gh secret set NOTARY_KEY_ID
gh secret set NOTARY_ISSUER_ID
```

The workflow keeps them in a keychain of its own and removes it, also when a step fails. It runs only for tags pushed to this repository, never for pull requests.

## Local main check

Install the hook once per clone. Preserve any pre-existing hook and call `scripts/pre-push` with the original input if you already use one.

```sh
hook=$(git rev-parse --git-path hooks/pre-push)
test ! -e "$hook" && install -m 755 scripts/pre-push "$hook"
scripts/check-main.sh
```

The hook checks the commit being sent to `refs/heads/main`, including pushes from a differently named branch. Start from that commit with a clean checkout. It runs the Blood checks and tests, packages the Mac app with a local signature, runs [Android checks](android.md#tests) and compares both signed package revisions and versions. Run it before pushing to keep long builds outside the Git connection. Subsequent pushes can reuse a successful result for the same commit and artifacts. No device, installation, release credentials or GitHub runner is needed.

This check is local. Other clones, `--no-verify` and GitHub's merge button can bypass it. Merge locally and push the verified commit to `main`. GitHub Actions runs only on manual dispatch or a release tag, which calls CI before packaging. Opening a pull request or pushing a branch starts no hosted job.

## Each release

1. Change `VERSION` in `core/core.blood`, the only place that has it, and merge that to `main`.
2. Tag that commit and push the tag:

```sh
git switch main && git pull
git tag "v$(scripts/version.sh)" && git push origin "v$(scripts/version.sh)"
```

3. When the workflow is done, download the zip from the draft release, open the app on a Mac, and publish the draft.

A tag that differs from `VERSION`, or is not on `main`, stops the workflow. So does a rejected notarisation; Apple's reasons are then in the log.

## On your own Mac

`scripts/package-mac.sh` needs no credentials and signs for this Mac only. With the certificate in your keychain it does what the workflow does:

```sh
xcrun notarytool store-credentials noltz   # once; asks for the key
NOLTZ_SIGN_IDENTITY="Developer ID Application: …" NOLTZ_NOTARY_PROFILE=noltz scripts/package-mac.sh
```

## Entitlements

None. Noltz makes no code at run time, loads only Apple's libraries and is not sandboxed, so the hardened runtime needs no exceptions. Local builds have it on as well, so that a problem with it shows before a release.

## Other parts

- **Icon.** `assets/icon.swift` draws it. After changing it, run `scripts/icon.sh` and commit `assets/Noltz.icns` too.
- **Blood in CI.** `scripts/install-blood.sh` downloads the release from `anomalyco/blood` and compares it with a checksum kept in the script. When `toolchain` in `workspace.blood` changes, change the version and checksum there.
