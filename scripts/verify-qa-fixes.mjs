import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

// Resolve the Windows junction once so Vite and its workers share one root.
const root = realpathSync(fileURLToPath(new URL('..', import.meta.url)));
const evidence = join(root, 'output', 'qa-fixes');
const temp = join(evidence, 'tmp');
mkdirSync(temp, { recursive: true });
const commands = {
	build: ['--import', 'tsx', 'scripts/e2e-build.mjs'],
	unit: [
		'node_modules/vitest/vitest.mjs',
		'run',
		'--reporter=json',
		`--outputFile=${join(evidence, 'unit-results.json')}`,
	],
	browser: [
		'node_modules/@playwright/test/cli.js',
		'test',
		'--config',
		'tests/e2e/qa-fixes.config.ts',
	],
	types: ['node_modules/typescript/bin/tsc', '--noEmit', '--pretty', 'false'],
};
const requested = process.argv[2] ?? 'all';
if (requested !== 'all' && !(requested in commands))
	throw new Error('Use build, unit, browser, types, or all.');
let failed = false;
for (const [name, args] of Object.entries(commands)) {
	if (requested !== 'all' && requested !== name) continue;
	const result = spawnSync(process.execPath, args, {
		cwd: root,
		env: {
			...process.env,
			TEMP: temp,
			TMP: temp,
			...(name === 'build'
				? {
						NEXT_DIST_DIR: '.next-build-qa-production',
						NEXT_WEBPACK_BUILD_WORKER: 'false',
					}
				: {}),
			...(name === 'browser' &&
			existsSync(join(root, '.next-build-qa-production', 'BUILD_ID'))
				? { QA_PRODUCTION: 'true' }
				: {}),
		},
		stdio: 'inherit',
	});
	if (result.error) console.error(result.error.message);
	if (result.status !== 0) failed = true;
}
process.exitCode = failed ? 1 : 0;
