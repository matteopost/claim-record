// Production start script.
//
// Prints the addresses phones and the laptop should open, then starts
// the built SvelteKit Node server. Run `npm start` and read the URLs.

import os from 'node:os';

const port = process.env.PORT || 3000;

// Find this machine's address on the local network, so the printed
// URLs work directly on the phones in the room.
function findLocalNetworkAddress() {

  const interfaces = os.networkInterfaces();

  for (const name of Object.keys(interfaces)) {
    for (const entry of interfaces[name]) {
      if (entry.family === 'IPv4' && !entry.internal) {
        return entry.address;
      }
    }
  }

  return 'localhost';
}

const address = findLocalNetworkAddress();
const base = 'http://' + address + ':' + port;

console.log('');
console.log('Community claim record — local pilot server');
console.log('');
console.log('  Participants (phones):  ' + base + '/');
console.log('  Observer (laptop):      ' + base + '/observer');
console.log('  Institution (read only):' + base + '/institution');
console.log('');
console.log('All devices must be on the same local network.');
console.log('');

process.env.HOST = '0.0.0.0';
process.env.PORT = String(port);

// Start the built server.
await import('../build/index.js');
