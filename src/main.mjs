import {
	app,
	BrowserWindow,
	dialog,
	ipcMain,
	Menu,
	session,
	shell,
} from 'electron';
import { ensureProtocolRegistration } from './protocol.mjs';
import {
	checkDesktopService,
	createBrowserSignIn,
} from './browser-sign-in.mjs';
import { electronClient } from '@better-auth/electron/client';
import { createAuthClient } from 'better-auth/client';
import { parseSetCookieHeader } from 'better-auth/cookies';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import {
	DESKTOP_AUTH_CALLBACK,
	DESKTOP_CLIENT_ID,
	DESKTOP_PROTOCOL,
} from './auth-config.mjs';
import {
	isAppUrl,
	isBillingUrl,
	isGoogleSignInUrl,
	isExternalUrl,
	parseAuthCallback,
	resolveAppOrigin,
} from './policy.mjs';

// Replaced by the desktop build. Only the public origin is bundled; no .env,
// database credentials, provider secrets, or web server code is shipped.
const builtOrigin = __FORKAI_DESKTOP_ORIGIN__;
const origin = resolveAppOrigin(
	(!app.isPackaged && process.env.FORKAI_DESKTOP_URL) || builtOrigin,
	app.isPackaged
);
const startUrl = `${origin}/chat`;
const recoveryPath = path.join(__dirname, 'recovery.html');
const recoveryUrl = pathToFileURL(recoveryPath).href;
let mainWindow;
let desktopSession;
let refreshBillingOnFocus = false;
let pendingCallback;
let completingAuth = false;

// Chromium owns the persistent session. The auth integration needs only
// temporary storage while exchanging a browser authorization code with PKCE.
const temporaryAuthStorage = new Map();
const desktopAuth = createAuthClient({
	baseURL: origin,
	plugins: [
		electronClient({
			clientID: DESKTOP_CLIENT_ID,
			protocol: DESKTOP_PROTOCOL,
			callbackPath: DESKTOP_AUTH_CALLBACK,
			signInURL: `${origin}/desktop/auth`,
			storage: {
				getItem: (key) => temporaryAuthStorage.get(key),
				setItem: (key, value) => temporaryAuthStorage.set(key, value),
			},
			disableCache: true,
			userImageProxy: { enabled: false },
		}),
	],
});

const protocolOptions = {
	execPath: process.execPath,
	entryPoint: process.argv[1],
	smoke: !app.isPackaged && process.env.FORKAI_DESKTOP_SMOKE === '1',
	registerDevelopment: process.env.FORKAI_DESKTOP_REGISTER_DEV_PROTOCOL === '1',
};
const browserSignIn = createBrowserSignIn({
	registerProtocol: () => ensureProtocolRegistration(app, protocolOptions),
	checkService: () => checkDesktopService(origin),
	requestAuth: (options) => desktopAuth.requestAuth(options),
	clearStorage: () => temporaryAuthStorage.clear(),
	showError: (title, message) => {
		focusWindow();
		dialog.showErrorBox(title, message);
	},
});
async function startBrowserSignIn(provider) {
	if (!completingAuth) await browserSignIn.start(provider);
}

function focusWindow() {
	if (!mainWindow || mainWindow.isDestroyed()) return;
	if (mainWindow.isMinimized()) mainWindow.restore();
	mainWindow.show();
	mainWindow.focus();
}

async function loadApp(url = startUrl) {
	if (!mainWindow || mainWindow.isDestroyed()) return;
	try {
		await mainWindow.loadURL(url);
	} catch {
		// did-fail-load displays the local recovery page.
	}
}

async function completeAuth(url) {
	const token = parseAuthCallback(url, DESKTOP_PROTOCOL, DESKTOP_AUTH_CALLBACK);

	if (!token || completingAuth) return;
	if (!app.isReady() || !desktopSession) {
		pendingCallback = url;
		return;
	}
	if (!browserSignIn.isWaiting()) {
		focusWindow();
		dialog.showErrorBox(
			'Sign-in has expired',
			'Start sign-in again from ForkAI Desktop and finish in your browser.'
		);
		return;
	}
	browserSignIn.complete();
	completingAuth = true;

	try {
		const result = await desktopAuth.authenticate({
			token,
			fetchOptions: {
				onSuccess: async ({ response }) => {
					const cookies = parseSetCookieHeader(
						response.headers.get('set-cookie') || ''
					);
					if (
						![...cookies.keys()].some((name) => name.endsWith('.session_token'))
					) {
						throw new Error('No session cookie returned');
					}
					for (const [name, cookie] of cookies) {
						if (!name.replace(/^__Secure-/, '').startsWith('better-auth.'))
							continue;
						await desktopSession.cookies.set({
							url: origin,
							name,
							// Preserve the encoded wire value; the parser decodes percent escapes.
							value: encodeURIComponent(cookie.value),
							path: cookie.path || '/',
							secure: origin.startsWith('https:'),
							httpOnly: Boolean(cookie.httponly),
							sameSite:
								cookie.samesite === 'none'
									? 'no_restriction'
									: cookie.samesite === 'strict'
										? 'strict'
										: 'lax',
							...(cookie['max-age'] !== undefined
								? { expirationDate: Date.now() / 1000 + cookie['max-age'] }
								: cookie.expires
									? { expirationDate: cookie.expires.getTime() / 1000 }
									: {}),
						});
					}
				},
			},
		});

		if (result.error) throw new Error('Authorization failed');

		await desktopSession.cookies.flushStore();

		if (!mainWindow || mainWindow.isDestroyed()) createWindow();
		await loadApp();
		focusWindow();
	} catch {
		dialog.showErrorBox(
			'Sign-in could not be completed',
			'Start sign-in again from ForkAI Desktop and finish in your browser.'
		);
	} finally {
		browserSignIn.reset();
		completingAuth = false;
	}
}

async function openNavigation(url) {
	// Older deployed login pages may still navigate to Google directly.
	// Route that same-origin OAuth request through the verified desktop handoff.
	if (isGoogleSignInUrl(url, origin)) await startBrowserSignIn('google');
	else await openExternal(url);
}

async function openExternal(url) {
	if (!isExternalUrl(url)) return;
	try {
		await shell.openExternal(url);
		if (isBillingUrl(url)) {
			refreshBillingOnFocus = true;
			await loadApp(`${origin}/chat/billing`);
		}
	} catch {
		dialog.showErrorBox('Could not open link', 'Try opening this link again.');
	}
}

function isTrustedSender(event, allowRecovery = false) {
	return (
		event.sender === mainWindow?.webContents &&
		event.senderFrame === event.sender.mainFrame &&
		(isAppUrl(event.senderFrame.url, origin) ||
			(allowRecovery && event.senderFrame.url === recoveryUrl))
	);
}

function createWindow() {
	mainWindow = new BrowserWindow({
		title: 'ForkAI',
		width: 1440,
		height: 940,
		minWidth: 800,
		minHeight: 600,
		backgroundColor: '#0c1110',
		show: false,
		icon: path.join(__dirname, 'icon.png'),
		webPreferences: {
			session: desktopSession,
			preload: path.join(__dirname, 'preload.cjs'),
			nodeIntegration: false,
			contextIsolation: true,
			sandbox: true,
			webSecurity: true,
			webviewTag: false,
		},
	});
	const contents = mainWindow.webContents;
	mainWindow.once('ready-to-show', () => mainWindow?.show());
	mainWindow.on('closed', () => {
		mainWindow = undefined;
	});
	mainWindow.on('focus', () => {
		if (refreshBillingOnFocus && isAppUrl(contents.getURL(), origin)) {
			refreshBillingOnFocus = false;
			contents.reload();
		}
	});
	contents.on('will-attach-webview', (event) => event.preventDefault());
	contents.on('will-navigate', (event, url) => {
		if (isAppUrl(url, origin)) return;
		event.preventDefault();
		void openNavigation(url);
	});
	contents.on('will-redirect', (event, url, _isInPlace, isMainFrame) => {
		if (!isMainFrame) return;
		if (isAppUrl(url, origin)) return;
		event.preventDefault();
		void openNavigation(url);
	});
	contents.setWindowOpenHandler(({ url }) => {
		if (isAppUrl(url, origin)) void loadApp(url);
		else void openNavigation(url);
		return { action: 'deny' };
	});
	contents.on(
		'did-fail-load',
		(_event, code, _description, _url, mainFrame) => {
			if (mainFrame && code !== -3 && contents.getURL() !== recoveryUrl) {
				void mainWindow?.loadFile(recoveryPath);
			}
		}
	);
	contents.on('render-process-gone', () => {
		void mainWindow?.loadFile(recoveryPath);
	});
	void loadApp();
}

function installMenu() {
	const mac = process.platform === 'darwin';
	Menu.setApplicationMenu(
		Menu.buildFromTemplate([
			...(mac ? [{ role: 'appMenu' }] : []),
			{
				label: 'File',
				submenu: [
					{
						label: 'Open Chat',
						accelerator: 'CmdOrCtrl+Shift+H',
						click: () => {
							void loadApp();
						},
					},
					{
						label: 'Sign In Using Browser',
						click: () => {
							void startBrowserSignIn();
						},
					},
					{ type: 'separator' },
					{ role: mac ? 'close' : 'quit' },
				],
			},
			{ role: 'editMenu' },
			{
				label: 'View',
				submenu: [
					{
						label: 'Reload',
						accelerator: 'CmdOrCtrl+R',
						click: () => {
							if (isAppUrl(mainWindow?.webContents.getURL(), origin))
								mainWindow.webContents.reload();
							else void loadApp();
						},
					},
					...(app.isPackaged ? [] : [{ role: 'toggleDevTools' }]),
					{ type: 'separator' },
					{ role: 'resetZoom' },
					{ role: 'zoomIn' },
					{ role: 'zoomOut' },
					{ type: 'separator' },
					{ role: 'togglefullscreen' },
				],
			},
			{
				label: 'History',
				submenu: [
					{
						label: 'Back',
						accelerator: mac ? 'Cmd+[' : 'Alt+Left',
						click: () => {
							const history = mainWindow?.webContents.navigationHistory;
							if (history?.canGoBack()) history.goBack();
						},
					},
					{
						label: 'Forward',
						accelerator: mac ? 'Cmd+]' : 'Alt+Right',
						click: () => {
							const history = mainWindow?.webContents.navigationHistory;
							if (history?.canGoForward()) history.goForward();
						},
					},
				],
			},
			{ role: 'windowMenu' },
		])
	);
}

// Register only our own protocol; every callback is validated and exchanged
// using the integration's in-memory PKCE verifier before cookies are installed.
if (!app.requestSingleInstanceLock()) {
	app.quit();
} else {
	app.setName('ForkAI');

	app.on('open-url', (event, url) => {
		event.preventDefault();
		void completeAuth(url);
	});
	app.on('second-instance', (_event, argv) => {
		const callback = argv.find((arg) =>
			parseAuthCallback(arg, DESKTOP_PROTOCOL, DESKTOP_AUTH_CALLBACK)
		);
		if (callback) void completeAuth(callback);
		else if (!mainWindow && app.isReady()) createWindow();
		focusWindow();
	});
	app.whenReady().then(() => {
		if (app.isPackaged || protocolOptions.registerDevelopment) {
			try {
				ensureProtocolRegistration(app, protocolOptions);
			} catch {
				/* Report an actionable error when sign-in is requested. */
			}
		}
		desktopSession = session.fromPartition('persist:forkai');
		desktopSession.setPermissionRequestHandler(
			(contents, permission, callback, details) => {
				callback(
					contents === mainWindow?.webContents &&
						details.isMainFrame &&
						isAppUrl(details.requestingUrl, origin) &&
						permission === 'clipboard-sanitized-write'
				);
			}
		);
		desktopSession.setPermissionCheckHandler(
			(contents, permission, requestingOrigin) =>
				contents === mainWindow?.webContents &&
				isAppUrl(requestingOrigin, origin) &&
				permission === 'clipboard-sanitized-write'
		);
		desktopSession.on('will-download', (_event, item) => {
			item.setSaveDialogOptions({
				title: 'Save ForkAI export',
				defaultPath: path.join(
					app.getPath('downloads'),
					path.basename(item.getFilename())
				),
			});
		});
		ipcMain.handle('forkai:google-sign-in', async (event) => {
			if (!isTrustedSender(event)) throw new Error('Untrusted sign-in request');
			await startBrowserSignIn('google');
		});
		ipcMain.handle('forkai:retry', async (event) => {
			if (!isTrustedSender(event, true))
				throw new Error('Untrusted reload request');
			await loadApp();
		});
		installMenu();
		createWindow();
		const callback =
			pendingCallback ||
			process.argv.find((arg) =>
				parseAuthCallback(arg, DESKTOP_PROTOCOL, DESKTOP_AUTH_CALLBACK)
			);
		if (callback) void completeAuth(callback);
	});
	app.on('activate', () => {
		if (!mainWindow && app.isReady()) createWindow();
	});
	app.on('window-all-closed', () => {
		if (process.platform !== 'darwin') app.quit();
	});
}
