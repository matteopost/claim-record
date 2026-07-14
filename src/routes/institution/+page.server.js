// Opening the institution view is an EXPORT in the specification:
// the record is being read outward. The event is recorded here,
// server side, every time the page is loaded.

import { recordExport } from '$lib/server/session-state.js';

export function load() {

  recordExport('institution-view-opened');

  return {};
}
