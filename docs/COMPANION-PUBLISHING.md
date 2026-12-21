# Publishing the LeurCast module to Bitfocus Companion

The module lives in `tools/companion-module`. It is laid out like Bitfocus's own JavaScript template (yarn 4, prettier, MIT
`LICENSE`, `companion/HELP.md`, `companion/manifest.json`, the Bitfocus check and release workflows in `.github/`), and
`companion-module-check` and `companion-module-build` pass on it (Round 57).

Its Companion id is **`leurcast-presenter`** since Round 136 (version 1.2.0; before that `cuedeck-presenter`, kept in the manifest's
`legacyIds` so a Companion connection made with the old id carries over), so its repository is
**`bitfocus/companion-module-leurcast-presenter`**: Bitfocus
requires the id to be the repository name without `companion-module-`, and published modules live in the `bitfocus`
organisation on GitHub.

The steps below follow Bitfocus's "Releasing your module" page (companion.free › for developers › module development › module
lifecycle). Steps 1 and 4 need you: your Slack account and your Bitfocus Developer Portal login (with GitHub).

## 1. Ask for the repository (first release only)

Join the Bitfocus Slack (link on companion.free) and post in **#module-development**:

> Hello! I'd like a module repository for LeurCast, church presentation software (https://leurcast.badua.uk/).
> Module name: **leurcast-presenter** (manufacturer LeurCast, product LeurCast). My GitHub username: **<your username>**.
> The module is ready: Companion module API 2.1, it uses LeurCast's local WebSocket API with live feedbacks, variables and presets,
> and `companion-module-check` passes.

They create `bitfocus/companion-module-leurcast-presenter` and give your GitHub account write access.

## 2. Push the module

`cuedeck-module-repo-1.1.0.zip` (sent with Round 62) is the module as its own git repository with two commits and two tags:
`v1.0.0` (the first release, as sent with Round 57) and `v1.1.0` (the vMix and OBS buttons; needs LeurCast Round 59 or later).
Push both, but **submit only v1.0.0 first**; submit v1.1.0 once v1.0.0 is approved (or ask the reviewers whether they would rather
review v1.1.0 straight away). Or make it yourself from `tools/companion-module` (everything in that folder, including the dot-files).

```
cd companion-module-leurcast-presenter
git remote add origin https://github.com/bitfocus/companion-module-leurcast-presenter.git
git push -u origin main
git push origin v1.0.0 v1.1.0
```

The commits in the zip are signed as "Ruel Badua <noreply@cuedeck.invalid>". To use your own GitHub identity, before pushing run
`git rebase --root --exec "git commit --amend --reset-author --no-edit"`, then `git tag -f v1.0.0 HEAD~1` and `git tag -f v1.1.0 HEAD`.

Pushing runs Bitfocus's **Companion Module Checks** workflow on GitHub. It should be green.

## 3. Check the maintainer details

In `companion/manifest.json`, `maintainers` holds your name and website. Bitfocus's example also has an `email`. Add one if you want
users or reviewers to reach you that way (it is public).

## 4. Submit the version

1. Open the **Bitfocus Developer Portal** (developer.bitfocus.io) and log in with GitHub.
2. **My Connections** › **leurcast-presenter** › **Submit Version** (bottom of the page).
3. Choose the tag **v1.0.0** and click **Submit**. The status shows **Pending**.
4. After v1.0.0 is approved, **Submit Version** again with the tag **v1.1.0**.

Volunteers review it. Feedback arrives in the portal. Once approved, it is in Companion's module list for everyone (Companion 4.0+;
the module needs Companion 5.0 or later for module API 2.1).

## Later versions

1. Change the module in LeurCast's `tools/companion-module`, then run `yarn companion-module-check` and `yarn package` there.
2. Raise `version` in its `package.json` (`1.0.1`, `1.1.0`, …). The manifest's `version` stays `0.0.0`: the build fills it in.
3. Commit and push to the Bitfocus repository, tag `v<version>`, push the tag, and **Submit Version** in the portal again.

## Before Bitfocus approves it

Anyone can use the module already. Run `yarn package` in `tools/companion-module` (the older `cuedeck-presenter-1.1.0.tgz` still works), then in
Companion choose **Modules › Import module package**.
