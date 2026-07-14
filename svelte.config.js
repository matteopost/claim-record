// SvelteKit configuration.
// The Node adapter makes the app build into one plain Node server,
// so the whole pilot runs with a single command on one laptop.

import adapter from '@sveltejs/adapter-node';

const config = {
  kit: {
    adapter: adapter()
  }
};

export default config;
