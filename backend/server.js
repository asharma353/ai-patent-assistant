import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { chatRouter } from './routes/chat.js';
import { patentRouter } from './routes/patent.js';
import { patentSearchRouter } from './routes/patentSearch.js';
import { overlapAnalysisRouter } from './routes/overlapAnalysis.js';
import { connectRedis, disconnectRedis, redisService } from './services/redisService.js';
import { endpointRateLimits, globalRateLimiter } from './middleware/rateLimiter.js';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// Middleware
app.use(cors());
app.use(express.json());

// Global rate limiter (optional - can be removed if too restrictive)
// app.use('/api', globalRateLimiter);

// Routes with rate limiting
app.use('/api/chat', endpointRateLimits.chat, chatRouter);
app.use('/api/patent', patentRouter);
app.use('/api/patent-search', endpointRateLimits.search, patentSearchRouter);
app.use('/api/overlap', endpointRateLimits.overlap, overlapAnalysisRouter);

// Health check with Redis status
app.get('/health', async (req, res) => {
  const redisHealthy = await redisService.healthCheck();
  res.json({
    status: 'ok',
    message: 'Patent Assist API is running',
    redis: redisHealthy ? 'connected' : 'disconnected',
    timestamp: new Date().toISOString(),
  });
});

// Async startup with Redis connection
async function startServer() {
  try {
    // Connect to Redis (non-blocking - app will work without it)
    console.log('🔄 Connecting to Redis...');
    await connectRedis();
    
    // Start Express server
    app.listen(PORT, () => {
      console.log(`\n${'='.repeat(50)}`);
      console.log(`🚀 Patent Assist API Server Started`);
      console.log(`${'='.repeat(50)}`);
      console.log(`📍 Port: ${PORT}`);
      console.log(`🔗 Health: http://localhost:${PORT}/health`);
      console.log(`⚡ Redis: ${redisService.isConnected ? 'Connected ✅' : 'Disconnected ⚠️'}`);
      console.log(`${'='.repeat(50)}\n`);
    });
  } catch (error) {
    console.error('❌ Failed to start server:', error);
    process.exit(1);
  }
}

// Graceful shutdown
async function gracefulShutdown(signal) {
  console.log(`\n⚠️  Received ${signal}. Starting graceful shutdown...`);
  
  try {
    // Close Redis connection
    await disconnectRedis();
    console.log('✅ Redis connection closed');
    
    console.log('👋 Server shutdown complete');
    process.exit(0);
  } catch (error) {
    console.error('❌ Error during shutdown:', error);
    process.exit(1);
  }
}

// Register shutdown handlers
process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));

// Start the server
startServer();
