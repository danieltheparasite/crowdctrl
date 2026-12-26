// Free public MQTT relays used to pass (encrypted) messages between phones. No account or key.
// The host listens on all of them; each player uses the first one that answers.
// Swap in your own broker here if you outgrow these.
window.CTRL_BROKERS = [
  'wss://broker.emqx.io:8084/mqtt',
  'wss://broker.hivemq.com:8884/mqtt',
  'wss://test.mosquitto.org:8081/mqtt',
];
