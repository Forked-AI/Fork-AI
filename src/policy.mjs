export function resolveAppOrigin(candidate, packaged = false) {
	const url = new URL(candidate);
	const loopback = ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
	if (
		url.username ||
		url.password ||
		url.pathname !== '/' ||
		url.search ||
		url.hash ||
		(url.protocol !== 'https:' &&
			(packaged || url.protocol !== 'http:' || !loopback))
	) {
		throw new Error(
			'Use an HTTPS app origin, or HTTP localhost during development.'
		);
	}
	return url.origin;
}

export function isAppUrl(candidate, origin) {
	try {
		const url = new URL(candidate);
		return url.origin === origin && !url.username && !url.password;
	} catch {
		return false;
	}
}

export function isExternalUrl(candidate) {
	try {
		const url = new URL(candidate);
		return (
			!url.username &&
			!url.password &&
			['https:', 'http:', 'mailto:'].includes(url.protocol)
		);
	} catch {
		return false;
	}
}

export function parseAuthCallback(candidate, scheme, callbackPath) {
	try {
		const url = new URL(candidate);
		if (
			url.protocol !== `${scheme}:` ||
			`/${url.hostname}${url.pathname}` !== callbackPath ||
			url.username ||
			url.password ||
			url.port ||
			url.search ||
			!url.hash.startsWith('#token=')
		)
			return null;
		const token = decodeURIComponent(url.hash.slice(7));
		return /^[A-Za-z0-9_-]{1,4096}={0,2}$/.test(token) ? token : null;
	} catch {
		return null;
	}
}

export function isBillingUrl(candidate) {
	try {
		const url = new URL(candidate);
		return (
			url.protocol === 'https:' &&
			['checkout.stripe.com', 'billing.stripe.com'].includes(url.hostname)
		);
	} catch {
		return false;
	}
}

export function isGoogleSignInUrl(candidate, origin) {
	try {
		const url = new URL(candidate);
		return (
			url.protocol === 'https:' &&
			url.hostname === 'accounts.google.com' &&
			!url.username &&
			!url.password &&
			!url.port &&
			['/o/oauth2/v2/auth', '/o/oauth2/auth'].includes(url.pathname) &&
			url.searchParams.get('redirect_uri') ===
				origin + '/api/auth/callback/google'
		);
	} catch {
		return false;
	}
}
