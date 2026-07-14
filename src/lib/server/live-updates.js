// Live updates over Server Sent Events.
//
// Every connected device (phones, the observer laptop, the institution
// view) holds one open SSE connection. Whenever the session changes,
// the server pushes the fresh public snapshot to all of them, so every
// screen in the room shows the same state at the same time.

// The set of currently connected clients. Each entry is a function
// that writes one SSE message to that client.
const connectedClients = new Set();


// Called by the /api/events endpoint when a device connects.
export function addClient(sendFunction) {
  connectedClients.add(sendFunction);
}


// Called when a device disconnects.
export function removeClient(sendFunction) {
  connectedClients.delete(sendFunction);
}


// Push a snapshot to every connected device. A client that fails to
// receive (for example a phone that just left the network) is dropped.
export function broadcastToAllClients(snapshot) {

  const message = JSON.stringify(snapshot);

  for (const sendFunction of connectedClients) {
    try {
      sendFunction(message);
    } catch (error) {
      connectedClients.delete(sendFunction);
    }
  }
}
