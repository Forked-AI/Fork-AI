const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld(
	'forkDesktop',
	Object.freeze({
		signInWithGoogle: () => ipcRenderer.invoke('forkai:google-sign-in'),
		retry: () => ipcRenderer.invoke('forkai:retry'),
	})
);
