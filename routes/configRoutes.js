const express =  require('express');
const { JobModel } = require('../models/JobConfig');


const configRouter = express.Router();

configRouter.get('/', async(req, res)=>{
    const cfg = await JobModel.findOne({name:"default"});
    res.json(cfg||null);
})

configRouter.post('/', async(req, res)=>{
    const payload = {...req.body, name:"default"};
    const cfg =  await JobModel.findOneAndUpdate(
        {name:"default"}, payload,{upsert:true, new:true}
    );
    res.json(cfg);
})

module.exports = {configRouter};