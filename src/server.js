const app = require('./app');
const config = require('./config');

app.listen(config.port, () => {
  console.log(`SafeCartKids API listening on port ${config.port}`);
});
