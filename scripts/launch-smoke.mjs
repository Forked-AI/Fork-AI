import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { fileURLToPath } from 'node:url';

const workspace = fileURLToPath(new URL('../', import.meta.url));
const listener = createServer();
await new Promise((resolve, reject) => {
	listener.once('error', reject);
	listener.listen(0, '127.0.0.1', resolve);
});
const port = listener.address().port;
await new Promise((resolve) => listener.close(resolve));

const server = spawn(
	process.execPath,
	[
		'node_modules/next/dist/bin/next',
		'start',
		'--hostname',
		'127.0.0.1',
		'-p',
		String(port),
	],
	{ cwd: workspace, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }
);
// Drain logs so the server cannot block on a full pipe. Never print environment data.
server.stdout.resume();
server.stderr.resume();
let startupError;
server.on('error', (error) => {
	startupError = error;
});
const baseUrl = `http://127.0.0.1:${port}`;

async function request(path) {
	return fetch(`${baseUrl}${path}`, {
		redirect: 'manual',
		signal: AbortSignal.timeout(10000),
	});
}

try {
	let ready = false;
	for (let attempt = 0; attempt < 30; attempt++) {
		if (startupError) throw startupError;
		assert.equal(
			server.exitCode,
			null,
			'Production server exited before becoming ready; run the build first'
		);
		try {
			const response = await request('/');
			assert.equal(response.status, 200);
			ready = true;
			break;
		} catch {
			await new Promise((resolve) => setTimeout(resolve, 500));
		}
	}
	assert.ok(ready, 'Production server did not become ready');

	for (const [source, target] of [
		['/landing', '/'],
		['/prelaunch', '/chat'],
		['/prelaunch?source=legacy', '/chat?source=legacy'],
	]) {
		const response = await request(source);
		assert.equal(response.status, 308, `${source} must redirect permanently`);
		assert.equal(
			new URL(response.headers.get('location'), baseUrl).pathname +
				new URL(response.headers.get('location'), baseUrl).search,
			target
		);
	}

	const home = await request('/');
	const markup = await home.text();
	assert.match(markup, /href="\/chat"/);
	assert.match(markup, /Start Chat/);
	assert.doesNotMatch(markup, /href="\/prelaunch"/);
	const policy = home.headers.get('content-security-policy');
	assert.ok(policy?.includes("script-src 'self'"));
	assert.ok(policy.includes("frame-ancestors 'none'"));
	assert.doesNotMatch(policy, /unsafe-eval|unpkg|va\.vercel-scripts/);

	for (const path of [
		'/chat',
		'/login',
		'/signup',
		'/robots.txt',
		'/sitemap.xml',
	]) {
		const response = await request(path);
		assert.equal(response.status, 200, `${path} must remain accessible`);
		if (path === '/chat') {
			assert.equal(response.headers.get('x-robots-tag'), 'noindex, nofollow');
		}
		if (path === '/sitemap.xml') {
			assert.doesNotMatch(
				await response.text(),
				/<loc>[^<]*\/(?:chat|landing|prelaunch)<\/loc>/
			);
		}
	}
	console.log(
		'Launch smoke checks passed: homepage, legacy redirects, guest chat, auth pages, SEO, and production security headers.'
	);
} catch (error) {
	console.error(`Launch smoke checks failed: ${error.message}`);
	process.exitCode = 1;
} finally {
	server.kill();
}
