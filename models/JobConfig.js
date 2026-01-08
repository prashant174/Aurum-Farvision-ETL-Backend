const mongoose =  require('mongoose');

const RuleSchema  = new mongoose.Schema({
    name: {type:String, required:true},
    subjectKey: {type:String, required:true},
    fromFilter:{type:String, required:true},
    allowedExtCsv:{type:String, default:".csv, .xlsx, .xls"},
    mailbox :{type:String, default:"INBOX"},
    daysLookBack:{type:Number, default:7},
    saveDir: {type:String, default:""}
},{_id:false, timestamps:true});

const JobConfigSchema = new mongoose.Schema({
    name: {type:String, default:"default", unique:true},

    imapHost:     { type: String, default: "imap.gmail.com" },
  imapPort:     { type: Number, default: 993 },
  imapSecure:   { type: Boolean, default: true },
  imapUser:     { type: String, required: true },         
  imapPass:     { type: String, required: true },

  mailbox:      { type: String, default: "INBOX" },
  daysLookback: { type: Number, default: 7 },
  baseSaveDir:  { type: String, default: "" },            

  rules:        { type: [RuleSchema], default: [] },

  schedule:     { type: String, default: "10 7 * * *" },  
  enabled:      { type: Boolean, default: false },

   lastRunAt: Date,
  schedulerRunning: { type: Boolean, default: false }

},{ timestamps: true });

const JobModel = mongoose.model('JobConfig', JobConfigSchema);

module.exports = {JobModel};