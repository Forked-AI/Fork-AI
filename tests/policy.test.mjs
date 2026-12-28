import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
	isAppUrl,
	isBillingUrl,
	isExternalUrl,
	parseAuthCallback,
	resolveAppOrigin,
} from '../src/policy.mjs';

test('packaged apps require HTTPS and development HTTP is loopback only', () => {
	assert.equal(resolveAppOrigin('https://forkai.tech'), 'https://forkai.tech');
	assert.equal(
		resolveAppOrigin('http://localhost:3000'),
		'http://localhost:3000'
	);
	assert.equal(resolveAppOrigin('http://[::1]:3000'), 'http://[::1]:3000');
	for (const url of [
		'http://localhost:3000',
		'http://example.com',
		'file:///chat',
		'https://user:pass@example.com',
		'https://example.com/chat',
		'https://example.com/?secret=1',
	]) {
		assert.throws(() => resolveAppOrigin(url, true));
	}
	assert.throws(() => resolveAppOrigin('http://example.com'));
});

test('navigation remains on the exact app origin', () => {
	const origin = 'https://forkai.tech';
	assert.equal(isAppUrl(`${origin}/chat?next=/admin`, origin), true);
	for (const url of [
		'https://forkai.tech.evil.test/chat',
		'https://forkai.tech@evil.test',
		'http://forkai.tech/chat',
		'javascript:alert(1)',
		'https://forkai.tech:8443/chat',
		'https://user@forkai.tech',
	]) {
		assert.equal(isAppUrl(url, origin), false);
	}
});

test('external links cannot launch files, scripts, or arbitrary OS protocols', () => {
	assert.equal(isExternalUrl('https://example.com/article'), true);
	assert.equal(isExternalUrl('mailto:hi@fork-ai.com'), true);
	for (const url of [
		'file:///C:/Windows/system32/calc.exe',
		'javascript:alert(1)',
		'data:text/html,hello',
		'ms-settings:privacy',
		'https://user:password@example.com',
		'invalid',
	]) {
		assert.equal(isExternalUrl(url), false);
	}
});

test('auth callbacks validate protocol, route, and bounded authorization code', () => {
	const parse = (url) =>
		parseAuthCallback(url, 'tech.forkai.desktop', '/auth/callback');
	assert.equal(
		parse('tech.forkai.desktop://auth/callback#token=abc_DEF-123'),
		'abc_DEF-123'
	);
	assert.equal(
		parse('tech.forkai.desktop://auth/callback#token=abc_DEF-123=='),
		'abc_DEF-123=='
	);
	assert.equal(
		parse('tech.forkai.desktop://auth/callback#token=abc_DEF-123%3D%3D'),
		'abc_DEF-123=='
	);
	for (const url of [
		'https://auth/callback#token=abc',
		'tech.forkai.desktop://evil/callback#token=abc',
		'tech.forkai.desktop://user@auth/callback#token=abc',
		'tech.forkai.desktop://auth/callback?next=evil#token=abc',
		'tech.forkai.desktop://auth/callback#token=abc&evil=1',
		`tech.forkai.desktop://auth/callback#token=${'a'.repeat(4097)}`,
	]) {
		assert.equal(parse(url), null);
	}
});

test('billing return refresh is limited to Stripe checkout and portal', () => {
	assert.equal(isBillingUrl('https://checkout.stripe.com/c/pay/123'), true);
	assert.equal(isBillingUrl('https://billing.stripe.com/p/session/123'), true);
	assert.equal(isBillingUrl('https://checkout.stripe.com.evil.test'), false);
	assert.equal(isBillingUrl('https://example.com'), false);
});
