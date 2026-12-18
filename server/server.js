import dotenv from 'dotenv';
import app from './app.js';
import connectDB from './config/db.js';

// Load Environment Variables
dotenv.config();

const PORT = process.env.PORT || 5000;

// Connect to MongoDB
connectDB().then(() => {
  // Start server after successful db connection
  app.listen(PORT, () => {
    console.log(`Server is running in ${process.env.NODE_ENV || 'development'} mode on port ${PORT}`);
  });
}).catch((err) => {
  console.error(`Database connection failed: ${err.message}`);
  process.exit(1);
});
