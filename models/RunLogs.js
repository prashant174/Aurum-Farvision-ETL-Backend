const mongoose= require('mongoose');

const logsSchema=  new mongoose.Schema({
    runAt: {type:Date, default:Date.now},
    savedFiles:[String],
    errors:[String]
},{ timestamps:true });

const RunLogsModel= mongoose.model('RunLogs', logsSchema);
module.exports= {RunLogsModel};