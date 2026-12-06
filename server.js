const path = require('node:path');
const { LinkStore } = require('./src/store');
const { createApp } = require('./src/app');

const PORT = Number(process.env.PORT || 3000);
const BASE_URL = (process.env.BASE_URL || `http://localhost:${PORT}`).replace(/\/+$/, '');
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data', 'links.json');

const store = new LinkStore(DATA_FILE);
const server = createApp({ store, baseUrl: BASE_URL });

server.listen(PORT, () => {
  console.log(`URL shortener listening on ${BASE_URL} (port ${PORT})`);
});
