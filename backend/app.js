const express = require('express');
const cors = require('cors');
const requestLogger = require('./middleware/requestLogger');
const errorHandler = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const hubRoutes = require('./routes/hubRoutes');
const parcelRoutes = require('./routes/parcelRoutes');
const systemRoutes = require('./routes/systemRoutes');

const app = express();

app.use(
  cors({
    origin: true,
    exposedHeaders: ['X-Cache', 'X-Lookup-Ms'],
  })
);
app.use(express.json());

// Global requestLogger applied to every request
app.use(requestLogger);

// Mount all REST endpoints under /api/v1/
app.use('/api/v1', systemRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/hubs', hubRoutes);
app.use('/api/v1/parcels', parcelRoutes);

// 404 handler for unmatched API routes
app.use((req, res) => {
  res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

app.use(errorHandler);

module.exports = app;
