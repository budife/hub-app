import app from './app';
import config from './config/env';

app.listen(config.port, () => {
  console.log(`hub-api listening on port ${config.port} (${config.env})`);
});
