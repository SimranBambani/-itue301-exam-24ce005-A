require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');

// Register EventEmitter listeners once at server startup
require('./listeners/notificationListener');

const PORT = Number(process.env.PORT) || 5000;
const MONGO_URI = process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/swiftparcel';

async function startServer() {
  try {
    await mongoose.connect(MONGO_URI);
    console.log(`Connected to MongoDB at ${MONGO_URI}`);

    app.listen(PORT, () => {
      console.log(`SwiftParcel API server running on http://localhost:${PORT}/api/v1`);
    });
  } catch (err) {
    console.error('Failed to start SwiftParcel server:', err.message);
    process.exit(1);
  }
}

startServer();
