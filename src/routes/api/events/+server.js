// GET /api/events
// The live update stream, Server Sent Events. Every device holds one of
// these connections open. On connect it receives the current snapshot,
// and afterwards a fresh snapshot every time anything changes.

import { addClient, removeClient } from '$lib/server/live-updates.js';
import { buildPublicSnapshot } from '$lib/server/snapshot.js';
import { getSession } from '$lib/server/session-state.js';

export function GET() {

  let sendToThisClient;
  let heartbeatTimer;

  const stream = new ReadableStream({

    start(controller) {

      const encoder = new TextEncoder();

      sendToThisClient = (message) => {
        controller.enqueue(encoder.encode('data: ' + message + '\n\n'));
      };

      addClient(sendToThisClient);

      // Send the current state immediately on connect.
      sendToThisClient(JSON.stringify(buildPublicSnapshot(getSession())));

      // A comment line every 25 seconds keeps the connection alive
      // through proxies and phone power saving.
      heartbeatTimer = setInterval(() => {
        try {
          controller.enqueue(encoder.encode(': heartbeat\n\n'));
        } catch (error) {
          clearInterval(heartbeatTimer);
        }
      }, 25000);
    },

    cancel() {
      removeClient(sendToThisClient);
      clearInterval(heartbeatTimer);
    }
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      'Connection': 'keep-alive'
    }
  });
}
