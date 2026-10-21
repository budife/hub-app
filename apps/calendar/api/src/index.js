const app = require('./app');
const config = require('./config/env');

app.listen(config.port, () => {
  console.log(`buca-api listening on port ${config.port} (${config.env})`);
});
