# Code signing and the Windows checks (Round 53)

Windows shows a blue "Windows protected your PC" (SmartScreen) warning for installers that are not signed, and churches'
IT volunteers rightly hesitate to click "Run anyway". Signing tells Windows who made the installer and that nobody changed
it afterwards. Everything is wired up; what is left is buying or setting up a signing identity and adding it as GitHub
secrets. Until then the builds work exactly as before, just unsigned.

## What happens on GitHub

| Workflow | When | What it does |
| --- | --- | --- |
| `.github/workflows/windows.yml` (Windows check) | every push to master/main, every pull request, or by hand | audit, typecheck, tests, build, the installer (signed if set up), `scripts/check-packaged.mjs`, the Licence Maker and its fuses. Nothing is published; the installer and reports are kept as a workflow artifact for 14 days. |
| `.github/workflows/release.yml` (Release) | a `v*.*.*` tag | the same checks, then publishes **exactly the installer that was checked** (`scripts/publish-release.mjs`). |

`scripts/check-packaged.mjs` on Windows:

1. The fuses are set and the archive hash embedded in `LeurCast.exe` matches `resources\app.asar` (`scripts/verify-package.mjs`).
2. The unpacked app passes its smoke test (`LeurCast.exe --smoke-test=report.json`): the key store must be **DPAPI**, the
   library database opens with WAL and its migrations, the licence key and machine id work, the built-in designs are there,
   and the app runs from `app.asar`. The smoke test uses a throw-away profile, never the real library.
3. The installer installs silently for the current user (`/S /D=…`), the installed copy passes the same smoke test, and the
   uninstaller removes it.
4. A copy whose `app.asar` was changed by one bit **refuses to start**.
5. When signed: the installer, `LeurCast.exe` and the uninstaller have a *Valid* Authenticode signature.

Run it by hand after `npm run dist` with `npm run check:package` (Linux and macOS run steps 1–2 only).

## Option 1: Azure Trusted Signing (recommended)

About USD 10 a month, no USB token, and the certificate is renewed for you. Individuals and organisations with three or more
years of history can be verified (check the current eligibility on Microsoft's page before signing up).

1. In the Azure portal create a **Trusted Signing account**, complete **identity validation**, then create a
   **certificate profile** (Public Trust).
2. Create an **app registration** (Microsoft Entra ID), make a client secret, and give the app the role
   **Trusted Signing Certificate Profile Signer** on the signing account.
3. In GitHub: *Settings → Secrets and variables → Actions → New repository secret*, add:

| Secret | Value |
| --- | --- |
| `AZURE_TENANT_ID` | the directory (tenant) id |
| `AZURE_CLIENT_ID` | the app registration's client id |
| `AZURE_CLIENT_SECRET` | its client secret |
| `AZURE_SIGNING_ENDPOINT` | e.g. `https://eus.codesigning.azure.net` (the region of the account) |
| `AZURE_SIGNING_ACCOUNT` | the Trusted Signing account name |
| `AZURE_SIGNING_PROFILE` | the certificate profile name |
| `WIN_PUBLISHER_NAME` | the name on the certificate, exactly (e.g. the CN shown in the profile) |

## Option 2: a code-signing certificate file

An OV or EV certificate you can export as `.pfx` (many EV certificates now live on a hardware token or a cloud HSM and
cannot be exported; then use that vendor's signing service or Option 1).

| Secret | Value |
| --- | --- |
| `CSC_LINK` | the `.pfx` as base64 (`base64 -w0 cert.pfx`), or an https link to it |
| `CSC_KEY_PASSWORD` | its password |
| `WIN_PUBLISHER_NAME` | the subject CN of the certificate, exactly |

## Checking the set-up

`npm run signing` (or `node scripts/signing.mjs --explain`) says which way it will sign, or what is missing. A half-done
set-up is reported, never silently ignored. Secret values are never printed or put on a command line; names are checked
for unsafe characters.

Once everything works, set the repository **variable** `REQUIRE_SIGNED_RELEASES` to `true`
(*Settings → Secrets and variables → Actions → Variables*): a release then fails instead of publishing an unsigned installer.

If the releases repository named in `electron-builder.yml` (`publish.owner`/`publish.repo`) is not the repository the
workflow runs in, add a `RELEASES_TOKEN` secret (a fine-grained token with *Contents: read and write* on that repository).

## Updates are checked against the publisher

With `WIN_PUBLISHER_NAME` set, the build also turns on `verifyUpdateCodeSignature`: installed copies only install an update
that is signed by the same publisher. A fake update cannot be installed even if the release page were compromised.
**Keep the same publisher name** when the certificate is renewed or you switch between the two options, or installed copies
will refuse the update (they can still be updated by downloading the installer by hand).

## SmartScreen reputation

A new certificate (OV or Trusted Signing) may still show the warning for the first few hundred downloads while Microsoft
builds reputation for it; it goes away on its own. EV certificates used to skip this, but no longer do.
