import { spawnSync } from 'node:child_process';
import {
	assertDisposableDatabase,
	e2eEnvironment,
} from '../tests/e2e/environment.ts';

assertDisposableDatabase();
const result = spawnSync(
	process.execPath,
	['node_modules/next/dist/bin/next', 'build'],
	{
		env: { ...process.env, ...e2eEnvironment },
		stdio: 'inherit',
	}
);
process.exit(result.status ?? 1);
