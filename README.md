# ForkAI Desktop

ForkAI Desktop runs the existing ForkAI web application in a sandboxed Electron
window on Windows and macOS. It uses the same UI, API routes, accounts, chat
history, models, attachments, collections, skills, sharing, marketplace, themes,
exports, admin tools, and Stripe billing as the deployed web application. It
requires internet access and the existing backend services. It does not bundle
PostgreSQL, Redis, workers, model servers, or provider secrets.

## Local development

This project is independent of the ForkAI web repository. Install its own
dependencies here with `pnpm install`. Start the web application separately
(for example, run `pnpm dev` in `../Fork-AI`), then run `pnpm dev` in this folder.
The desktop development window opens `http://localhost:3000/chat` by default.
Use `FORKAI_DESKTOP_DEV_URL` to select another local or deployed web origin. If
Electron's binary is missing after dependency installation, run
`node node_modules/electron/install.js` once.

Development runs do not register the system return link by default, so they cannot
overwrite an installed app. To test browser sign-in against a local server, explicitly
set `FORKAI_DESKTOP_REGISTER_DEV_PROTOCOL=1` before `pnpm dev`. Launch the installed
app again afterwards to restore its return link.

The desktop shell uses normal Chromium file selection, clipboard writes, blob
downloads, and a persistent, isolated session. Edit, zoom, fullscreen, history,
and reload are available from the native application menu. A local recovery page
offers retry when the service cannot be reached.

## Authentication and billing

Email/password login remains inside the application. Google sign-in uses the
system browser through the official Better Auth Electron integration. Its
short-lived authorization code is bound to an in-memory PKCE verifier and state.
The `tech.forkai.desktop` protocol returns to the desktop process, which
exchanges the code and installs the server-issued session cookies into Chromium.
Session tokens and operating-system APIs are not exposed to page JavaScript.

Before opening the browser, the app repairs and verifies its own return-link
registration and checks `/api/desktop/auth-config` for compatible server support.
Missing server support, connection failures, expired callbacks, and unfinished
browser sign-in produce an actionable message. Browser sign-in expires after two
minutes and can be retried. Older web login pages that navigate straight to
Google are routed through the same desktop handoff.

The File menu's **Sign In Using Browser** also supports signing in with an
existing browser account. After login, explicitly choose **Continue to ForkAI
Desktop**. The web deployment must include the auth integration and
`/desktop/auth` route from this change before desktop sign-in can work. Keep
Better Auth and the web API on the configured app origin.

External links and Stripe checkout/portal open in the system browser. The app
returns to its billing page and refreshes billing status when it regains focus.
Web email verification, password-reset emails, subscriptions, storage,
providers, and background workers keep their existing server configuration.

## Build installers

Set `FORKAI_DESKTOP_URL` to the public **HTTPS origin** of the deployed ForkAI
service. The default is `https://forkai.tech`. This is public build-time
configuration, and is fixed in packaged apps. No web `.env` file is copied.

```powershell
$env:FORKAI_DESKTOP_URL = 'https://forkai.tech'
pnpm package:win
```

On a Mac:

```sh
FORKAI_DESKTOP_URL=https://forkai.tech pnpm package:mac
```

Outputs appear in `release/`:

- Windows: x64 `.exe` installer, with installation directory and shortcuts.
- macOS: separate Intel and Apple silicon `.dmg` installers and `.zip` archives.

Use the **Desktop Installers** GitHub Actions workflow to build both platforms
on their native runners. It accepts the deployed app origin and uploads the
installers as workflow artifacts. Tags matching `desktop-v*` also trigger
builds; set the repository variable `FORKAI_DESKTOP_URL` to override the default
origin. The workflow does not publish a release or deploy the web app.

Unsigned builds can be produced without signing credentials. For distribution,
configure `WIN_CSC_LINK` / `WIN_CSC_KEY_PASSWORD` for Windows signing, and
`MAC_CSC_LINK` / `MAC_CSC_KEY_PASSWORD` plus `APPLE_ID`,
`APPLE_APP_SPECIFIC_PASSWORD`, and `APPLE_TEAM_ID` for macOS signing and
notarization. Certificates must belong to the app's publisher.

The desktop version follows this project's `package.json`. Web feature updates are
available on the next app load; Electron or shell updates require a new
installer. Automatic installer updates and offline AI inference are not
included.

## Validation

Run `pnpm test`, `pnpm test:smoke`, and the platform packaging command.
Before distributing signed releases, test on both platforms: guest chat,
email/password and Google login, browser handoff, session persistence, streaming
and cancellation, branching/graph interactions, upload/download, selective
sharing/import, clipboard, collections/skills, marketplace, account
export/deletion, themes, admin access, billing checkout and portal, external
links, and reconnect/retry. Live flows need the deployed backend and its
configured providers; building an installer alone does not verify them.
