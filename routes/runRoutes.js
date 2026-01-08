const express = require('express');
const cron = require('node-cron');
const { runImapJobMulti } = require('../services/imapService');
const { JobModel } = require('../models/JobConfig');
const { RunLogsModel } = require('../models/RunLogs');
require('dotenv').config();

const runRouter = express.Router();

// 🔥 GLOBAL RUN PROGRESS STATE
let runProgress = {
  running: false,
  step: null,       // FETCHING | PROCESSING | SAVING | DONE
  files: []
};


let currentTask = null;
let isRunning = false;
let runTimeout = null;


async function executeRun(cfg,saveDirEnv){
    const logs = await runImapJobMulti({SAVE_DIR:saveDirEnv}, cfg);
    return logs;
}

// function startscheduler(cfg, saveDirEnv) {
//   if (currentTask) {
//     currentTask.stop();
//     currentTask = null;
//   }

//   if (!cfg?.enabled) {
//     console.log("🚫 Scheduler disabled");
//     return;
//   }

//   currentTask = cron.schedule(
//     cfg.schedule || "*/2 * * * *",
//     async () => {
//       try {
//         console.log("⏰ AUTO RUN:", new Date().toLocaleString());

//         const freshCfg = await JobModel.findOne({ name: "default" });
//         if (!freshCfg?.enabled) return;

//         const logs = await executeRun(freshCfg, saveDirEnv);

//         await RunLogsModel.create({
//           savedFiles: logs.savedFiles,
//           errors: logs.errors,
//         });
//       } catch (err) {
//         console.error("❌ AUTO RUN ERROR:", err.message);
//       }
//     },
//     { timezone: "Asia/Kolkata" }
//   );

//   currentTask.start();
//   console.log("✅ Scheduler started with:", cfg.schedule);
// }

// function startscheduler(cfg, saveDirEnv) {

//   // stop existing
//   if (currentTask) {
//     currentTask.stop();
//     currentTask = null;
//   }

//   // update DB → scheduler stopped
//   JobModel.updateOne(
//     { name: "default" },
//     { schedulerRunning: false }
//   ).catch(()=>{});

//   if (!cfg?.enabled) {
//     console.log("🚫 Scheduler disabled");
//     return;
//   }

//   // currentTask = cron.schedule(
//   //   cfg.schedule,
//   //   async () => {
//   //     try {
//   //       console.log("⏰ AUTO RUN:", new Date().toLocaleString());

//   //       const freshCfg = await JobModel.findOne({ name: "default" });
//   //       if (!freshCfg?.enabled) return;

//   //       const logs = await executeRun(freshCfg, saveDirEnv);

//   //       await RunLogsModel.create({
//   //         savedFiles: logs.savedFiles,
//   //         errors: logs.errors
//   //       });

//   //       // 🔥 SAVE LAST RUN
//   //       await JobModel.updateOne(
//   //         { name: "default" },
//   //         {
//   //           lastRunAt: new Date(),
//   //           schedulerRunning: true
//   //         }
//   //       );

//   //     } catch (err) {
//   //       console.error("❌ AUTO RUN ERROR:", err.message);
//   //     }
//   //   },
//   //   { timezone: "Asia/Kolkata" }
//   // );

// currentTask = cron.schedule(cfg.schedule, async () => {

//   if (isRunning) {
//     console.log("⏭️ Previous run still in progress, skipping");
//     return;
//   }

//   isRunning = true;

//   try {
//     console.log("⏰ AUTO RUN START");

//     const freshCfg = await JobModel.findOne({ name: "default" });
//     if (!freshCfg?.enabled) return;

//     const logs = await executeRun(freshCfg, saveDirEnv);

//     await RunLogsModel.create({
//       savedFiles: logs.savedFiles,
//       errors: logs.errors
//     });

//     await JobModel.updateOne(
//       { name: "default" },
//       { lastRunAt: new Date() }
//     );

//   } catch (err) {
//     console.error("AUTO RUN ERROR:", err);
//   } finally {
//     isRunning = false;
//   }

// },{ timezone:"Asia/Kolkata" });


//   currentTask.start();

//   // 🔥 mark scheduler running
//   JobModel.updateOne(
//     { name: "default" },
//     { schedulerRunning: true }
//   ).catch(()=>{});

//   console.log("✅ Scheduler started:", cfg.schedule);
// }


function startscheduler(cfg, saveDirEnv) {

  /* Stop old scheduler */
  if (currentTask) {
    currentTask.stop();
    currentTask = null;
    console.log("🛑 Previous scheduler stopped");
  }

  /* Mark scheduler stopped in DB */
  JobModel.updateOne(
    { name: "default" },
    { schedulerRunning: false }
  ).catch(() => {});

  if (!cfg?.enabled) {
    console.log("🚫 Scheduler disabled");
    return;
  }

  /* Create new scheduler */
  currentTask = cron.schedule(
    cfg.schedule,
    async () => {

      /* Prevent overlapping runs */
      if (isRunning) {
        console.log("⏭️ Previous run still in progress, skipping");
        return;
      }

      isRunning = true;

      /* FAILSAFE: auto-reset if stuck */
      runTimeout = setTimeout(() => {
        console.warn("⚠️ Run timeout exceeded, forcing reset");
        isRunning = false;
      }, 30 * 60 * 1000); // 30 min

      try {
        console.log("⏰ AUTO RUN START:", new Date().toLocaleString());

        //progress fetching
        runProgress.running = true;
        runProgress.step = "FETCHING";
        runProgress.files = [];

        const freshCfg = await JobModel.findOne({ name: "default" });
        if (!freshCfg?.enabled) return;


        runProgress.step = "PROCESSING";

        const logs = await executeRun(freshCfg, saveDirEnv);

        runProgress.step = "SAVING";
        runProgress.files = logs.savedFiles || []

        await RunLogsModel.create({
          savedFiles: logs.savedFiles,
          errors: logs.errors
        });

        await JobModel.updateOne(
          { name: "default" },
          {
            lastRunAt: new Date(),
            schedulerRunning: true
          }
        );

        console.log("✅ AUTO RUN COMPLETE");

      } catch (err) {
        console.error("❌ AUTO RUN ERROR:", err);
      } finally {
        clearTimeout(runTimeout);
        isRunning = false;

        /* 🔥 PROGRESS DONE */
        runProgress.step = "DONE";
        runProgress.running = false;
      }
    },
    { timezone: "Asia/Kolkata" }
  );

  currentTask.start();

  JobModel.updateOne(
    { name: "default" },
    { schedulerRunning: true }
  ).catch(() => {});

  console.log("✅ Scheduler started:", cfg.schedule);
}



runRouter.post("/run", async(req, res)=>{
  const cfg = await JobModel.findOne({ name: "default" });
  if (!cfg) {
    return res.status(400).json({ error: "No configuration found" });
  }

  try {
    runProgress.running = true;
    runProgress.step = "PROCESSING";
    runProgress.files = [];

    const logs = await executeRun(cfg, process.env.SAVE_DIR);

    runProgress.step = "SAVING";
    runProgress.files = logs.savedFiles || [];

    await RunLogsModel.create({
      savedFiles: logs.savedFiles,
      errors: logs.errors
    });

    await JobModel.updateOne(
      { name: "default" },
      { lastRunAt: new Date() }
    );

    res.json(logs);
  } catch (err) {
    res.status(500).json({ error: err.message });
  } finally {
    runProgress.step = "DONE";
    runProgress.running = false;
  }
});



runRouter.post("/scheduler", async(req, res)=>{
    const {enabled, schedule} = req.body;
    const cfg = await JobModel.findOneAndUpdate(
        {name:"default"},
        {enabled, schedule},
        {upsert:true, new:true}
    );
    startscheduler(cfg, process.env.SAVE_DIR);
    res.json({ok:true, enabled:cfg.enabled, schedule:cfg.schedule});
});

runRouter.get("/logs", async(req,res)=>{
    const logs = await RunLogsModel.find().sort({createdAt:-1}).limit(20);
    res.json(logs);
})

runRouter.get("/scheduler/status", async (req, res) => {
  const cfg = await JobModel.findOne({ name: "default" });

  if (!cfg) {
    return res.json({ running:false });
  }

  res.json({
    running: !!cfg.schedulerRunning && !!cfg.enabled,
    enabled: cfg.enabled,
    schedule: cfg.schedule,
    lastRunAt: cfg.lastRunAt || null
  });
});

runRouter.get("/progress", (req, res) => {
  res.json(runProgress);
});

// currentTask = cron.schedule(
   
//   "*/5 * * * *",
//   async () => {
//     executeRun(await JobModel.findOne({ name: "default" }))
//     console.log("🔥 CRON WORKING:", new Date());
//   },
//   { timezone: "Asia/Kolkata" }
// );
// currentTask.start();

// currentTask.start()
module.exports = {runRouter,startscheduler};