


const { default: mongoose } = require('mongoose');
require('dotenv').config();
const connectDB  = ( ) =>{
   mongoose.connect(process.env.MONGODB_URI)
   console.log("MongoDB connected")
}

module.exports = {connectDB};
