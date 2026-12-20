// Accounts and My Articles are open in production.
export const accountsEnabled = true;
export const articlesEnabled = true;

// Viral discovery and topics remain local-development only until phase 2B.
export const phaseTwoEnabled = import.meta.env.DEV && import.meta.env.VITE_ENABLE_PHASE2 === 'true';

// Cloud extras & diagnostics remain local-development only in phase 2A.
export const diagnosticsEnabled = import.meta.env.DEV;
export const cloudPresetsEnabled = import.meta.env.DEV;
export const feishuEnabled = import.meta.env.DEV;
export const serverImageUploadEnabled = import.meta.env.DEV;
