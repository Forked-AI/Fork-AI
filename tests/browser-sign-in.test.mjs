import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ensureProtocolRegistration } from '../src/protocol.mjs';
import {
	checkDesktopService,
	createBrowserSignIn,
} from '../src/browser-sign-in.mjs';
import { isGoogleSignInUrl } from '../src/policy.mjs';
const config = {
	version: 1,
	clientID: 'forkai-desktop',
	protocol: 'tech.forkai.desktop',
	callbackPath: '/auth/callback',
};
test('repairs and verifies the handler against the packaged executable', () => {
	const calls = [];
	const app = {
		isPackaged: true,
		setAsDefaultProtocolClient: (...args) => {
			calls.push(args);
			return true;
		},
		isDefaultProtocolClient: (...args) => {
			calls.push(args);
			return true;
		},
	};
	ensureProtocolRegistration(app, { execPath: 'C:/Installed/ForkAI.exe' });
	assert.deepEqual(
		calls,
		Array(2).fill(['tech.forkai.desktop', 'C:/Installed/ForkAI.exe', []])
	);
	app.isDefaultProtocolClient = () => false;
	assert.throws(
		() =>
			ensureProtocolRegistration(app, { execPath: 'C:/Installed/ForkAI.exe' }),
		/Reinstall/
	);
});
test('development and smoke runs do not overwrite an installed callback handler', () => {
	let registered = false;
	const app = {
		isPackaged: false,
		setAsDefaultProtocolClient: () => {
			registered = true;
			return true;
		},
		isDefaultProtocolClient: () => true,
	};
	assert.throws(
		() => ensureProtocolRegistration(app, {}),
		/REGISTER_DEV_PROTOCOL/
	);
	ensureProtocolRegistration(app, { smoke: true });
	assert.equal(registered, false);
	ensureProtocolRegistration(app, {
		registerDevelopment: true,
		execPath: 'electron.exe',
		entryPoint: '.',
	});
	assert.equal(registered, true);
});
test('preflight requires the matching deployment and reports missing, offline and failed services', async () => {
	await checkDesktopService('https://forkai.tech', async (url, options) => {
		assert.equal(url, 'https://forkai.tech/api/desktop/auth-config');
		assert.equal(options.redirect, 'error');
		assert.equal(options.credentials, 'omit');
		return Response.json(config);
	});
	for (const response of [
		new Response('Not found', { status: 404 }),
		Response.json({ ...config, clientID: 'wrong' }),
		Response.json({ ...config, version: 2 }),
	]) {
		await assert.rejects(
			checkDesktopService('https://forkai.tech', async () => response),
			/has not enabled desktop sign-in/
		);
	}
	await assert.rejects(
		checkDesktopService('https://forkai.tech', async () => {
			throw new Error('DNS');
		}),
		/internet connection/
	);
	await assert.rejects(
		checkDesktopService(
			'https://forkai.tech',
			async () => new Response('', { status: 503 })
		),
		/temporarily unavailable/
	);
});
function fixture(overrides = {}) {
	const calls = [];
	let callback;
	const flow = createBrowserSignIn({
		registerProtocol: () => calls.push('register'),
		checkService: async () => calls.push('preflight'),
		requestAuth: async (options) => calls.push(options),
		showError: (...error) => calls.push(error),
		clearStorage: () => calls.push('clear'),
		setTimer: (cb) => {
			callback = cb;
			return 1;
		},
		clearTimer: () => calls.push('clearTimer'),
		...overrides,
	});
	return { flow, calls, expire: () => callback() };
}
test('protocol and deployment failures never open the browser', async () => {
	for (const overrides of [
		{
			registerProtocol: () => {
				throw new Error('Reinstall');
			},
		},
		{
			checkService: async () => {
				throw new Error('Update server');
			},
		},
	]) {
		const { flow, calls } = fixture(overrides);
		await flow.start('google');
		assert.equal(flow.isWaiting(), false);
		assert.equal(
			calls.some((value) => value?.provider === 'google'),
			false
		);
		assert.equal(calls.at(-1)[0], 'Sign-in could not start');
	}
});
test('successful callback clears its timeout; cancelled sign-in times out and can retry', async () => {
	const { flow, calls, expire } = fixture();
	await flow.start('google');
	assert.equal(flow.isWaiting(), true);
	assert.deepEqual(
		calls.find((value) => value?.provider),
		{ provider: 'google' }
	);
	flow.complete();
	assert.equal(flow.isWaiting(), false);
	await flow.start();
	expire();
	assert.equal(flow.isWaiting(), false);
	assert.equal(calls.at(-1)[0], 'Sign-in did not finish');
	await flow.start('google');
	assert.equal(flow.isWaiting(), true);
	flow.reset();
});
test('browser launch failure clears the pending attempt', async () => {
	const { flow, calls } = fixture({
		requestAuth: async () => {
			throw new Error('Browser unavailable');
		},
	});
	await flow.start('google');
	assert.equal(flow.isWaiting(), false);
	assert.match(calls.at(-1)[1], /Browser unavailable/);
});
test('legacy Google navigation is intercepted only for this app’s OAuth callback', () => {
	const origin = 'https://forkai.tech';
	const url =
		'https://accounts.google.com/o/oauth2/v2/auth?redirect_uri=' +
		encodeURIComponent(origin + '/api/auth/callback/google');
	assert.equal(isGoogleSignInUrl(url, origin), true);
	assert.equal(isGoogleSignInUrl(url, 'https://other.example'), false);
	assert.equal(
		isGoogleSignInUrl(
			url.replace('accounts.google.com', 'accounts.google.com.evil.test'),
			origin
		),
		false
	);
	assert.equal(
		isGoogleSignInUrl('https://accounts.google.com/', origin),
		false
	);
});
