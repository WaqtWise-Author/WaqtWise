# Security Policy

## Supported Versions

Only the latest release receives fixes.

## Reporting a Vulnerability

Please **do not** open a public issue for a security problem.
Use GitHub's private reporting: on the repository page open **Security → Report a vulnerability**.
If you cannot, open an issue that says only "I have a security report" without details, and we will arrange a
private way to receive it.

Please include: the version, what you did, what happened, and what you expected. We will acknowledge within a
few days and aim to fix confirmed problems in the next release, crediting you if you wish.

## What the App Does to Be Safe

- No remote content and no telemetry. The network is used for one thing only: updates, when the person asks (one file,
  `src/main/updater.js`; a test keeps it that way). The windows of the app never use the network.
- Updates come over HTTPS from this repository's GitHub releases. A download is refused if it does not match the SHA512
  checksum in the release, older versions are never installed, and nothing is downloaded or installed without a press of a
  button. The checksum comes from the same release, so until the installer is signed this does not protect against
  someone who takes over the GitHub account.
- Strict content security policy; browser permissions are refused; requests from the window to the main process
  are validated against a fixed list.
- The packaged app uses Electron Fuses (it cannot run as a plain Node program or with Node debugging switches).
- Backups are checked before anything is replaced: the data is validated, and only sounds and pictures that the data names are taken out of
  the zip, by their id. A backup brings back all settings, also "Start with Windows" and the daily update check.

## Checking a Download

Releases list SHA256 checksums; see [docs/WINDOWS_WARNING.md](docs/WINDOWS_WARNING.md).
