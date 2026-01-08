const express = require('express');
const { connectDB } = require('./config/db');
const { configRouter } = require('./routes/configRoutes');
const { runRouter, startscheduler } = require('./routes/runRoutes');
const cors = require('cors');
const { JobModel } = require('./models/JobConfig');
const app = express();
require('dotenv').config();

// Middleware to parse JSON bodies
app.use(cors())
app.use(express.json());

app.use("/api/config",configRouter);
app.use("/api/run",runRouter);



// Basic route
app.get('/', (req, res) => {
  res.json({ message: 'Hello World! Express server is running.' });
});

// Test route
app.get('/test', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date().toISOString() });
});



const PORT = process.env.PORT || 3000;

app.listen(PORT, async() => {
    try {

        await connectDB();
        const cfg = await JobModel.findOne({ name: "default" });
if (cfg) {
  startscheduler(cfg, process.env.SAVE_DIR);
}

         console.log(`Express server running on port ${PORT}`);
  console.log(`Visit http://localhost:${PORT} to test`);
        
    } catch (error) {
        console.error("Startup error:", error);
    }})