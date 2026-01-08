import { writable } from 'svelte/store';

// Stores the currently selected file path from the FilesBrowser.
// Value should be workspace-relative (e.g., "examples/login_activity_flow.mmd")
export const selectedPath = writable('');
