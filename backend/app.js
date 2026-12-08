const express = require('express');
const cors = require('cors');
const requestLogger = require('./middleware/requestLogger');
const notFoundHandler = require('./middleware/notFoundHandler');
const errorHandler = require('./middleware/errorHandler');
const authRoutes = require('./routes/authRoutes');
const hubRoutes = require('./routes/hubRoutes');
const parcelRoutes = require('./routes/parcelRoutes');
const systemRoutes = require('./routes/systemRoutes');

const app = express();

// 1. Global requestLogger before body parser and routers
app.use(requestLogger);

// 2. CORS + JSON body parser
app.use(
  cors({
    origin: true,
    exposedHeaders: ['X-Cache', 'X-Lookup-Ms'],
  })
);
app.use(express.json());

// 3. Routers under /api/v1/
app.use('/api/v1', systemRoutes);
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/hubs', hubRoutes);
app.use('/api/v1/parcels', parcelRoutes);

// 4. 404 handler for unknown routes
app.use(notFoundHandler);

// 5. Global error handler registered last
app.use(errorHandler);

module.exports = app;
