import { _electron } from '@playwright/test';
import { electron as electronAuth } from '@better-auth/electron';
import { betterAuth } from 'better-auth';
import { memoryAdapter } from 'better-auth/adapters/memory';
import { parseSetCookieHeader } from 'better-auth/cookies';
import { toNodeHandler } from 'better-auth/node';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { mkdir, mkdtemp, readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import './build.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
await mkdir(path.join(root, '.data'), { recursive: true });
const profile = await mkdtemp(path.join(root, '.data', 'desktop-smoke-'));
const downloadPath = path.join(profile, 'export.json');
let smokeAuth;
let serviceReady = false;
const server = createServer((request, response) => {
	if (request.url === '/api/desktop/auth-config') {
		response.setHeader('Content-Type', 'application/json');
		response.statusCode = serviceReady ? 200 : 404;
		response.end(
			JSON.stringify(
				serviceReady
					? {
							version: 1,
							clientID: 'forkai-desktop',
							protocol: 'tech.forkai.desktop',
							callbackPath: '/auth/callback',
						}
					: {}
			)
		);
		return;
	}
	if (request.url.startsWith('/api/auth/')) {
		void toNodeHandler(smokeAuth)(request, response);
		return;
	}
	response.setHeader('Content-Type', 'text/html');
	response.end(`<!doctype html><html><head><title>ForkAI Desktop Test</title></head><body>
		<h1>Desktop fixture</h1>
    <a id="google" href="https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=${encodeURIComponent('http://127.0.0.1:' + server.address().port + '/api/auth/callback/google')}">Google legacy sign-in</a>
		<a href="https://example.com/article" id="external">External link</a>
		<a href="https://checkout.stripe.com/c/pay/fixture" id="billing">Billing</a>
		<button id="download">Export</button>
		<script>document.querySelector('#download').onclick = () => {
			const link = document.createElement('a');
			link.href = URL.createObjectURL(new Blob(['{"exported":true}'], {type:'application/json'}));
			link.download = 'export.json'; link.click();
		};</script>
	</body></html>`);
});
await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const origin = `http://127.0.0.1:${port}`;
smokeAuth = betterAuth({
	baseURL: origin,
	secret: 'isolated-desktop-test-only-secret-thirty-two-characters',
	database: memoryAdapter({
		user: [],
		session: [],
		account: [],
		verification: [],
	}),
	emailAndPassword: { enabled: true },
	trustedOrigins: ['tech.forkai.desktop:/'],
	rateLimit: { enabled: false },
	plugins: [electronAuth({ clientID: 'forkai-desktop' })],
});
const env = {
	...process.env,
	FORKAI_DESKTOP_URL: origin,
	FORKAI_DESKTOP_SMOKE: '1',
};
delete env.ELECTRON_RUN_AS_NODE;
let electron;
async function launch() {
	electron = await _electron.launch({
		args: [path.resolve(root), `--user-data-dir=${profile}`],
		env,
		timeout: 30000,
	});
	const page = await electron.firstWindow();
	page.setDefaultTimeout(10000);
	await page.waitForURL(`${origin}/chat`);
	await page.getByRole('heading', { name: 'Desktop fixture' }).waitFor();
	return page;
}

try {
	let page = await launch();
	assert.deepEqual(
		await page.evaluate(() => ({
			node: typeof window.require,
			process: typeof window.process,
			bridges: Object.keys(window.forkDesktop).sort(),
		})),
		{
			node: 'undefined',
			process: 'undefined',
			bridges: ['retry', 'signInWithGoogle'],
		}
	);
	const preferences = await electron.evaluate(({ BrowserWindow }) => {
		const win = BrowserWindow.getAllWindows()[0];
		win.hide();
		const { sandbox, nodeIntegration, contextIsolation, webSecurity } =
			win.webContents.getLastWebPreferences();
		return { sandbox, nodeIntegration, contextIsolation, webSecurity };
	});
	assert.deepEqual(preferences, {
		sandbox: true,
		nodeIntegration: false,
		contextIsolation: true,
		webSecurity: true,
	});
	process.stdout.write(
		'PASS: app loads with a sandbox and two narrow desktop bridges\n'
	);
	assert.equal(
		await page.evaluate(
			async () =>
				(await navigator.permissions.query({ name: 'clipboard-write' })).state
		),
		'granted'
	);
	process.stdout.write(
		'PASS: clipboard writing is permitted for the app origin\n'
	);

	await electron.evaluate(({ shell, dialog, BrowserWindow }) => {
		globalThis.desktopSmokeDiagnostics = [];
		dialog.showErrorBox = (title, message) => {
			globalThis.desktopSmokeDiagnostics.push(title + ': ' + message);
			globalThis.desktopSmokeErrorResolve?.(title);
		};
		const contents = BrowserWindow.getAllWindows()[0].webContents;
		contents.on('did-finish-load', () =>
			globalThis.desktopSmokeDiagnostics.push('loaded')
		);
		contents.on('did-fail-load', (_event, code) =>
			globalThis.desktopSmokeDiagnostics.push(`load failed ${code}`)
		);
		globalThis.desktopSmokeExternal = [];
		shell.openExternal = async (url) => {
			globalThis.desktopSmokeExternal.push(url);
			globalThis.desktopSmokeExternalResolve?.(url);
		};
	});
	await page.evaluate(() => window.forkDesktop.signInWithGoogle());
	assert.deepEqual(
		await electron.evaluate(() => globalThis.desktopSmokeExternal),
		[]
	);
	assert.match(
		(await electron.evaluate(() => globalThis.desktopSmokeDiagnostics)).at(-1),
		/has not enabled desktop sign-in/
	);
	serviceReady = true;
	await page.evaluate(() => window.forkDesktop.signInWithGoogle());
	await electron.evaluate(
		async ({ app }, token) => {
			const error = new Promise((resolve) => {
				globalThis.desktopSmokeErrorResolve = resolve;
			});
			app.emit(
				'open-url',
				{ preventDefault() {} },
				'tech.forkai.desktop://auth/callback#token=' + token
			);
			await error;
		},
		Buffer.from(
			JSON.stringify({ state: 'invalid-state', identifier: 'invalid-code' })
		).toString('base64url')
	);
	assert.match(
		(await electron.evaluate(() => globalThis.desktopSmokeDiagnostics)).at(-1),
		/Sign-in could not be completed/
	);
	await electron.evaluate(() => {
		globalThis.desktopSmokeExternalWait = new Promise((resolve) => {
			globalThis.desktopSmokeExternalResolve = resolve;
		});
	});
	await page.locator('#google').click({ noWaitAfter: true });
	const legacyUrl = await electron.evaluate(
		() => globalThis.desktopSmokeExternalWait
	);
	assert.equal(
		new URL(legacyUrl).pathname,
		'/api/auth/electron/init-oauth-proxy'
	);
	assert.equal(page.url(), origin + '/chat');
	process.stdout.write(
		'PASS: missing deployment and invalid callbacks show errors; legacy Google links use the desktop handoff\n'
	);
	const browserAccount = await smokeAuth.api.signUpEmail({
		body: {
			name: 'Desktop Test',
			email: 'desktop@example.com',
			password: 'isolated-desktop-test-password',
		},
		asResponse: true,
	});
	assert.equal(browserAccount.status, 200);
	const browserCookie = browserAccount.headers
		.getSetCookie()
		.map((value) => value.split(';')[0])
		.join('; ');
	await page.evaluate(() => window.forkDesktop.signInWithGoogle());
	const browserUrl = new URL(
		(await electron.evaluate(() => globalThis.desktopSmokeExternal)).at(-1)
	);
	assert.equal(browserUrl.origin, origin);
	assert.equal(browserUrl.pathname, '/api/auth/electron/init-oauth-proxy');
	assert.equal(browserUrl.searchParams.get('code_challenge_method'), 'S256');
	const transfer = await smokeAuth.api.electronTransferUser({
		body: {},
		query: Object.fromEntries(browserUrl.searchParams),
		headers: new Headers({ cookie: browserCookie, origin }),
		asResponse: true,
	});
	assert.equal(transfer.status, 200);
	const authorization = parseSetCookieHeader(
		transfer.headers.get('set-cookie')
	).get('better-auth.forkai-desktop').value;
	const authPageLoaded = page.waitForEvent('domcontentloaded');
	await electron.evaluate(({ app }, callback) => {
		globalThis.desktopSmokeCallbackEmitted = app.emit('second-instance', {}, [
			'ForkAI.exe',
			callback,
		]);
	}, `tech.forkai.desktop://auth/callback#token=${authorization}`);
	await authPageLoaded;
	await page.waitForFunction(async () => {
		const session = await fetch('/api/auth/get-session').then((response) =>
			response.json()
		);
		return session?.user?.email === 'desktop@example.com';
	});
	await electron.evaluate(() => {
		globalThis.desktopSmokeExternal = [];
	});
	process.stdout.write(
		'PASS: browser authorization exchanges PKCE code and installs working session cookies\n'
	);
	await electron.evaluate(() => {
		globalThis.desktopSmokeExternalWait = new Promise((resolve) => {
			globalThis.desktopSmokeExternalResolve = resolve;
		});
	});
	await page.locator('#external').click({ noWaitAfter: true });
	await electron.evaluate(() => globalThis.desktopSmokeExternalWait);
	assert.equal(page.url(), `${origin}/chat`);
	assert.deepEqual(
		await electron.evaluate(() => globalThis.desktopSmokeExternal),
		['https://example.com/article']
	);
	await page.evaluate(() => {
		window.location.href = 'file:///C:/Windows/system32/calc.exe';
	});
	assert.deepEqual(
		await electron.evaluate(() => globalThis.desktopSmokeExternal),
		['https://example.com/article']
	);
	process.stdout.write(
		'PASS: external links leave the app and unsafe OS URLs are rejected\n'
	);
	// Reset Chromium's pending navigation after a deliberately blocked file URL.
	await electron.evaluate(async ({ BrowserWindow }, url) => {
		const contents = BrowserWindow.getAllWindows()[0].webContents;
		contents.stop();
		await contents.loadURL(url);
	}, `${origin}/chat`);

	await electron.evaluate(({ session }, savePath) => {
		globalThis.desktopSmokeDownload = new Promise((resolve, reject) => {
			session
				.fromPartition('persist:forkai')
				.once('will-download', (_event, item) => {
					item.setSavePath(savePath);
					item.once('done', (_done, state) =>
						state === 'completed' ? resolve(state) : reject(new Error(state))
					);
				});
		});
	}, downloadPath);
	await page.locator('#download').click();
	await electron.evaluate(() => globalThis.desktopSmokeDownload);
	assert.equal(await readFile(downloadPath, 'utf8'), '{"exported":true}');
	process.stdout.write(
		'PASS: blob account/conversation exports download correctly\n'
	);

	await page.locator('#billing').click({ noWaitAfter: true });
	await page.waitForURL(`${origin}/chat/billing`);
	assert.equal(
		(await electron.evaluate(() => globalThis.desktopSmokeExternal)).at(-1),
		'https://checkout.stripe.com/c/pay/fixture'
	);
	process.stdout.write(
		'PASS: Stripe opens externally and the app returns to billing\n'
	);

	await electron.context().addCookies([
		{
			name: 'desktop-smoke-session',
			value: 'persisted',
			url: origin,
			expires: Date.now() / 1000 + 3600,
		},
	]);
	await electron.evaluate(async ({ session }) => {
		await session.fromPartition('persist:forkai').cookies.flushStore();
	});
	await electron.close();
	page = await launch();
	assert.equal(
		(await electron.context().cookies()).find(
			(cookie) => cookie.name === 'desktop-smoke-session'
		)?.value,
		'persisted'
	);
	assert.equal(
		await page.evaluate(
			async () =>
				(
					await fetch('/api/auth/get-session').then((response) =>
						response.json()
					)
				)?.user?.email
		),
		'desktop@example.com'
	);
	const emailSignIn = await page.evaluate(async () => {
		await fetch('/api/auth/sign-out', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: '{}',
		});
		const response = await fetch('/api/auth/sign-in/email', {
			method: 'POST',
			headers: { 'Content-Type': 'application/json' },
			body: JSON.stringify({
				email: 'desktop@example.com',
				password: 'isolated-desktop-test-password',
				callbackURL: '/chat',
			}),
		});
		const result = await response.json();
		return {
			status: response.status,
			url: result.url,
			redirect: result.redirect,
		};
	});
	assert.deepEqual(emailSignIn, { status: 200, url: '/chat', redirect: true });
	assert.equal(page.url(), origin + '/chat');
	process.stdout.write(
		'PASS: real account sessions persist; email/password signs in on the app origin\n'
	);

	await electron.evaluate(async ({ BrowserWindow }) => {
		await BrowserWindow.getAllWindows()[0].loadURL(
			'data:text/html,<h1>Untrusted</h1>'
		);
	});
	assert.match(
		await page.evaluate(async () => {
			try {
				await window.forkDesktop.signInWithGoogle();
				return 'unexpected success';
			} catch (error) {
				return error.message;
			}
		}),
		/Untrusted sign-in request/
	);
	await electron.evaluate(async ({ BrowserWindow }, url) => {
		await BrowserWindow.getAllWindows()[0].loadURL(url);
	}, `${origin}/chat`);
	process.stdout.write(
		'PASS: desktop sign-in rejects requests from untrusted pages\n'
	);

	server.closeAllConnections();
	await new Promise((resolve) => server.close(resolve));
	await page.reload().catch(() => {});
	await page
		.getByRole('heading', { name: 'Let’s get you connected' })
		.waitFor();
	await new Promise((resolve) => server.listen(port, '127.0.0.1', resolve));
	await page.getByRole('button', { name: 'Try again' }).click();
	await page.getByRole('heading', { name: 'Desktop fixture' }).waitFor();
	process.stdout.write(
		'PASS: connection loss shows recovery, and retry reconnects\n'
	);
} catch (error) {
	if (electron)
		process.stderr.write(
			JSON.stringify(
				await electron.evaluate(() => globalThis.desktopSmokeDiagnostics)
			) + '\n'
		);
	throw error;
} finally {
	await electron?.close();
	server.closeAllConnections();
	await new Promise((resolve) => server.close(resolve));
}
