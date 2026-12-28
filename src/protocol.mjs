import path from 'node:path';
import { DESKTOP_PROTOCOL } from './auth-config.mjs';

export function ensureProtocolRegistration(app, options) {
	if (options.smoke) return;
	if (!app.isPackaged && !options.registerDevelopment) {
		throw new Error(
			'For development browser sign-in, enable FORKAI_DESKTOP_REGISTER_DEV_PROTOCOL=1. This replaces the installed app’s return link.'
		);
	}
	const args = app.isPackaged ? [] : [path.resolve(options.entryPoint)];
	const registered = app.setAsDefaultProtocolClient(
		DESKTOP_PROTOCOL,
		options.execPath,
		args
	);
	if (
		!registered ||
		!app.isDefaultProtocolClient(DESKTOP_PROTOCOL, options.execPath, args)
	) {
		throw new Error(
			'ForkAI could not set up its return link. Reinstall ForkAI Desktop, open it from your shortcut, and try again.'
		);
	}
}
