const express = require('express');
const authRoutes = require('./routes/auth.routes');
const keysRoutes = require('./routes/keys.routes');
const productsRoutes = require('./routes/products.routes');

const app = express();

app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok' }));

app.use('/api/auth', authRoutes);
app.use('/api/keys', keysRoutes);
app.use('/api/v1/products', productsRoutes);

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

module.exports = app;
