const path = require('node:path');
const root = __dirname;

module.exports = {
	appId: 'tech.forkai.desktop',
	productName: 'ForkAI',
	electronVersion: require('electron/package.json').version,
	directories: {
		app: '.',
		output: 'release',
		buildResources: 'dist',
	},
	files: ['dist/**/*', 'package.json', '!node_modules{,/**/*}'],
	extraMetadata: { version: require(path.join(root, 'package.json')).version },
	asar: true,
	npmRebuild: true,
	// esbuild already bundles every runtime dependency into main.cjs. Returning
	// false also prevents the packager from collecting any unbundled development modules.
	beforeBuild: async () => false,
	protocols: [
		{ name: 'ForkAI Desktop sign-in', schemes: ['tech.forkai.desktop'] },
	],
	artifactName: 'ForkAI-${version}-${os}-${arch}.${ext}',
	win: {
		target: [{ target: 'nsis', arch: ['x64'] }],
		icon: 'dist/icon.png',
		executableName: 'ForkAI',
	},
	nsis: {
		oneClick: false,
		perMachine: false,
		allowToChangeInstallationDirectory: true,
		createDesktopShortcut: true,
		createStartMenuShortcut: true,
		deleteAppDataOnUninstall: false,
	},
	mac: {
		target: [
			{ target: 'dmg', arch: ['x64', 'arm64'] },
			{ target: 'zip', arch: ['x64', 'arm64'] },
		],
		icon: 'dist/icon.png',
		category: 'public.app-category.productivity',
		hardenedRuntime: true,
	},
	// Packaging creates reviewable local artifacts. Publishing is a separate step.
	publish: null,
};
