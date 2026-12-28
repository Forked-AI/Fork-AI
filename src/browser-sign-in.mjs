import {
	DESKTOP_CLIENT_ID,
	DESKTOP_PROTOCOL,
	DESKTOP_AUTH_CALLBACK,
} from './auth-config.mjs';

export async function checkDesktopService(origin, fetchService = fetch) {
	let response;
	try {
		response = await fetchService(origin + '/api/desktop/auth-config', {
			redirect: 'error',
			credentials: 'omit',
			cache: 'no-store',
			signal: AbortSignal.timeout(8000),
		});
	} catch {
		throw new Error(
			'ForkAI could not reach the sign-in service. Check your internet connection and try again.'
		);
	}
	if (response.status >= 500)
		throw new Error(
			'ForkAI’s sign-in service is temporarily unavailable. Try again in a moment.'
		);
	let config;
	try {
		config = await response.json();
	} catch {
		/* Missing or outdated web deployment. */
	}
	if (
		!response.ok ||
		config?.version !== 1 ||
		config.clientID !== DESKTOP_CLIENT_ID ||
		config.protocol !== DESKTOP_PROTOCOL ||
		config.callbackPath !== DESKTOP_AUTH_CALLBACK
	) {
		throw new Error(
			'This ForkAI website has not enabled desktop sign-in yet. Its server needs the desktop sign-in update before Google or browser sign-in can return to this app.'
		);
	}
}

export function createBrowserSignIn({
	registerProtocol,
	checkService,
	requestAuth,
	showError,
	clearStorage,
	setTimer = setTimeout,
	clearTimer = clearTimeout,
	timeout = 120000,
}) {
	let starting = false;
	let waiting = false;
	let timer;
	function stopWaiting() {
		clearTimer(timer);
		timer = undefined;
		waiting = false;
	}
	function reset() {
		stopWaiting();
		clearStorage();
	}
	return {
		isWaiting: () => waiting,
		complete: stopWaiting,
		reset,
		async start(provider) {
			if (starting) return;
			starting = true;
			reset();
			try {
				registerProtocol();
				await checkService();
				// Set before opening the browser, since its callback can arrive immediately.
				waiting = true;
				await requestAuth(provider ? { provider } : undefined);
				if (waiting) {
					timer = setTimer(() => {
						reset();
						showError(
							'Sign-in did not finish',
							'If you closed or cancelled browser sign-in, start again from ForkAI Desktop. Finish sign-in and allow your browser to open ForkAI when prompted.'
						);
					}, timeout);
					timer?.unref?.();
				}
			} catch (error) {
				reset();
				showError(
					'Sign-in could not start',
					error.message || 'Start sign-in again from ForkAI Desktop.'
				);
			} finally {
				starting = false;
			}
		},
	};
}
