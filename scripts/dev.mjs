import { spawn } from 'node:child_process';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import './build.mjs';

const require = createRequire(import.meta.url);
const electron = require('electron');
const env = { ...process.env };
delete env.ELECTRON_RUN_AS_NODE;
const child = spawn(
	electron,
	[path.resolve(fileURLToPath(new URL('../', import.meta.url)))],
	{
		stdio: 'inherit',
		env: {
			...env,
			FORKAI_DESKTOP_URL: env.FORKAI_DESKTOP_DEV_URL || 'http://localhost:3000',
		},
	}
);
child.on('error', (error) => {
	process.stderr.write(`${error.message}\n`);
	process.exitCode = 1;
});
child.on('exit', (code) => {
	process.exitCode = code ?? 1;
});
