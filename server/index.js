const path = require('path');
const { createApp } = require('./app');
const port = Number(process.env.PORT) || 3000;
const app = createApp({ dbFile: process.env.DB_PATH || path.join(__dirname, '..', 'data', 'lankaline.db'), adminKey: process.env.ADMIN_KEY || '' });
app.listen(port, () => console.log(`Lankaline running at http://localhost:${port}` + (process.env.ADMIN_KEY ? `  (admin: http://localhost:${port}/admin)` : '  (admin off: set ADMIN_KEY)')));
