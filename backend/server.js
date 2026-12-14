import express from 'express';
import mongoose from 'mongoose';
import cors from 'cors';
import dotenv from 'dotenv';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';

dotenv.config();
const app = express();
app.use(cors({ origin: process.env.CLIENT_URL || 'https://staffsync-flax.vercel.app' }));
app.use(express.json());

const userSchema = new mongoose.Schema({ name:{type:String,required:true}, email:{type:String,required:true,unique:true}, password:{type:String,required:true}, role:{type:String,enum:['Admin','HR','Manager','Employee'],default:'Employee'}, department:{type:String,default:''}, jobTitle:{type:String,default:''}, phone:{type:String,default:''}, salary:{type:Number,default:0}, active:{type:Boolean,default:true} },{timestamps:true});
const User = mongoose.model('User', userSchema);
const attendanceSchema = new mongoose.Schema({ employee:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true}, date:{type:String,required:true}, checkIn:String, checkOut:String, status:{type:String,default:'Present'} },{timestamps:true});
const Attendance = mongoose.model('Attendance',attendanceSchema);
const leaveSchema = new mongoose.Schema({ employee:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true}, leaveType:String, fromDate:String, toDate:String, reason:String, status:{type:String,enum:['Pending','Approved','Rejected'],default:'Pending'}, reviewedBy:String },{timestamps:true});
const Leave = mongoose.model('Leave',leaveSchema);
const departmentSchema = new mongoose.Schema({name:{type:String,required:true,unique:true}, description:String, manager:String},{timestamps:true});
const Department = mongoose.model('Department',departmentSchema);
const payrollSchema = new mongoose.Schema({employee:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true}, month:String, year:Number, basic:Number, allowances:Number, deductions:Number, netSalary:Number, paid:{type:Boolean,default:false}},{timestamps:true});
const Payroll = mongoose.model('Payroll',payrollSchema);
const announcementSchema = new mongoose.Schema({title:String,message:String,createdBy:String},{timestamps:true});
const Announcement = mongoose.model('Announcement',announcementSchema);
const performanceSchema = new mongoose.Schema({employee:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},period:String,rating:Number,comments:String,reviewer:String},{timestamps:true});
const Performance = mongoose.model('Performance',performanceSchema);
const shiftSchema = new mongoose.Schema({employee:{type:mongoose.Schema.Types.ObjectId,ref:'User',required:true},shiftName:String,startTime:String,endTime:String,workDays:String},{timestamps:true});
const Shift = mongoose.model('Shift',shiftSchema);

const auth = (req,res,next) => { try { const token=(req.headers.authorization||'').replace('Bearer ',''); if(!token) return res.status(401).json({message:'Authentication required'}); req.user=jwt.verify(token,process.env.JWT_SECRET); next(); } catch { return res.status(401).json({message:'Invalid or expired token'}); } };
const allow = (...roles) => (req,res,next) => roles.includes(req.user.role) ? next() : res.status(403).json({message:'You do not have permission to perform this action'});
const safeUser = u => ({id:u._id,name:u.name,email:u.email,role:u.role,department:u.department,jobTitle:u.jobTitle,active:u.active});
app.get('/api/health',(req,res)=>res.json({status:'ok',app:'StaffSync API'}));
let databaseConnection;
const databaseUri = process.env.MONGODB_URI || (process.env.NODE_ENV === 'production' ? '' : 'mongodb://127.0.0.1:27017/staffsync');
app.use(async (req,res,next)=>{
  try {
    if (!databaseUri) {
      const err = new Error('MONGODB_URI is required in production');
      err.code = 'MONGODB_URI_MISSING';
      throw err;
    }
    if (mongoose.connection.readyState !== 1) {
      databaseConnection ||= mongoose.connect(databaseUri, { dbName: 'staffsync', authSource: 'admin' });
      await databaseConnection;
    }
    next();
  } catch (err) {
    databaseConnection = undefined;
    // Never log the connection URI or raw driver message; keep credentials out of logs.
    console.error('MongoDB connection failed:', err.code || err.name || 'UNKNOWN_ERROR');
    res.status(503).json({message:'Database unavailable'});
  }
});
app.post('/api/auth/register',async(req,res)=>{try{const {name,email,password,department,jobTitle,bootstrapSecret}=req.body;if(!name||!email||!password)return res.status(400).json({message:'Name, email and password are required'});if(password.length<8)return res.status(400).json({message:'Password must contain at least 8 characters'});if(await User.findOne({email}))return res.status(409).json({message:'Email is already registered'});const isFirst=await User.countDocuments()===0;const adminSetupCode=process.env.BOOTSTRAP_SECRET||process.env.BOOTSTRAP_ADMIN_SECRET;if(isFirst&&(!adminSetupCode||bootstrapSecret!==adminSetupCode))return res.status(403).json({message:'Admin setup code is required for the first account'});const user=await User.create({name,email,password:await bcrypt.hash(password,10),role:isFirst?'Admin':'Employee',department,jobTitle});const token=jwt.sign({id:user._id,role:user.role,name:user.name},process.env.JWT_SECRET,{expiresIn:'1d'});res.status(201).json({token,user:safeUser(user)});}catch(e){res.status(500).json({message:e.message});}});
app.post('/api/auth/login',async(req,res)=>{try{const user=await User.findOne({email:req.body.email});if(!user||!(await bcrypt.compare(req.body.password||'',user.password)))return res.status(401).json({message:'Incorrect email or password'});const token=jwt.sign({id:user._id,role:user.role,name:user.name},process.env.JWT_SECRET,{expiresIn:'1d'});res.json({token,user:safeUser(user)});}catch(e){res.status(500).json({message:e.message});}});
app.get('/api/auth/me',auth,async(req,res)=>{const u=await User.findById(req.user.id);if(!u)return res.status(404).json({message:'User not found'});res.json(safeUser(u));});
app.get('/api/dashboard',auth,async(req,res)=>{const leaveFilter=req.user.role==='Employee'?{employee:req.user.id}:{};const [employees,departments,pendingLeaves,todayAttendance,recentLeaves,announcements]=await Promise.all([User.countDocuments({active:true}),Department.countDocuments(),Leave.countDocuments({status:'Pending'}),Attendance.countDocuments({date:new Date().toISOString().slice(0,10)}),Leave.find(leaveFilter).populate('employee','name').sort({createdAt:-1}).limit(5),Announcement.find().sort({createdAt:-1}).limit(4)]);res.json({employees,departments,pendingLeaves,todayAttendance,recentLeaves,announcements});});
app.get('/api/employees',auth,allow('Admin','HR','Manager'),async(req,res)=>{const q=req.query.q;const filter=q?{$or:[{name:{$regex:q,$options:'i'}},{email:{$regex:q,$options:'i'}},{department:{$regex:q,$options:'i'}}]}:{};const users=await User.find(filter).sort({createdAt:-1});res.json(users.map(safeUser));});
app.post('/api/employees',auth,allow('Admin','HR'),async(req,res)=>{try{const {name,email,password,role,department,jobTitle,phone,salary}=req.body;if(!name||!email||!password)return res.status(400).json({message:'Name, email and temporary password are required'});const user=await User.create({name,email,password:await bcrypt.hash(password,10),role:role||'Employee',department,jobTitle,phone,salary:Number(salary)||0});res.status(201).json(safeUser(user));}catch(e){res.status(400).json({message:e.code===11000?'Email already exists':e.message});}});
app.patch('/api/employees/:id',auth,allow('Admin','HR'),async(req,res)=>{try{const updates={...req.body};delete updates.password;const u=await User.findByIdAndUpdate(req.params.id,updates,{new:true,runValidators:true});if(!u)return res.status(404).json({message:'Employee not found'});res.json(safeUser(u));}catch(e){res.status(400).json({message:e.message});}});
app.delete('/api/employees/:id',auth,allow('Admin'),async(req,res)=>{if(req.params.id===req.user.id)return res.status(400).json({message:'You cannot delete your own account'});await User.findByIdAndDelete(req.params.id);res.json({message:'Employee deleted'});});
app.get('/api/departments',auth,async(req,res)=>res.json(await Department.find().sort({name:1})));
app.post('/api/departments',auth,allow('Admin','HR'),async(req,res)=>{try{res.status(201).json(await Department.create(req.body));}catch(e){res.status(400).json({message:e.code===11000?'Department already exists':e.message});}});
app.delete('/api/departments/:id',auth,allow('Admin','HR'),async(req,res)=>{await Department.findByIdAndDelete(req.params.id);res.json({message:'Department deleted'});});
app.get('/api/attendance',auth,async(req,res)=>{const filter=req.user.role==='Employee'?{employee:req.user.id}:{};res.json(await Attendance.find(filter).populate('employee','name department').sort({date:-1}).limit(100));});
app.post('/api/attendance/check-in',auth,async(req,res)=>{const date=new Date().toISOString().slice(0,10);let record=await Attendance.findOne({employee:req.user.id,date});if(record?.checkIn)return res.status(409).json({message:'You have already checked in today'});if(!record)record=new Attendance({employee:req.user.id,date});record.checkIn=new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});await record.save();res.json(record);});
app.post('/api/attendance/check-out',auth,async(req,res)=>{const date=new Date().toISOString().slice(0,10);const record=await Attendance.findOne({employee:req.user.id,date});if(!record?.checkIn)return res.status(400).json({message:'Please check in first'});if(record.checkOut)return res.status(409).json({message:'You have already checked out'});record.checkOut=new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'});await record.save();res.json(record);});
app.get('/api/leaves',auth,async(req,res)=>{const filter=req.user.role==='Employee'?{employee:req.user.id}:{};res.json(await Leave.find(filter).populate('employee','name department').sort({createdAt:-1}));});
app.post('/api/leaves',auth,async(req,res)=>{const {leaveType,fromDate,toDate,reason}=req.body;if(!leaveType||!fromDate||!toDate||!reason)return res.status(400).json({message:'Please complete all leave fields'});res.status(201).json(await Leave.create({employee:req.user.id,leaveType,fromDate,toDate,reason}));});
app.patch('/api/leaves/:id/status',auth,allow('Admin','HR','Manager'),async(req,res)=>{if(!['Approved','Rejected'].includes(req.body.status))return res.status(400).json({message:'Invalid leave status'});const leave=await Leave.findByIdAndUpdate(req.params.id,{status:req.body.status,reviewedBy:req.user.name},{new:true}).populate('employee','name');if(!leave)return res.status(404).json({message:'Leave request not found'});res.json(leave);});
app.get('/api/payroll',auth,allow('Admin','HR'),async(req,res)=>{const filter=req.user.role==='Employee'?{employee:req.user.id}:{};res.json(await Payroll.find(filter).populate('employee','name department').sort({year:-1,month:1}));});
app.post('/api/payroll',auth,allow('Admin','HR'),async(req,res)=>{try{const basic=Number(req.body.basic)||0,allowances=Number(req.body.allowances)||0,deductions=Number(req.body.deductions)||0;res.status(201).json(await Payroll.create({...req.body,basic,allowances,deductions,netSalary:basic+allowances-deductions,employee:req.body.employee}));}catch(e){res.status(400).json({message:e.message});}});
app.patch('/api/payroll/:id/paid',auth,allow('Admin','HR'),async(req,res)=>{const p=await Payroll.findByIdAndUpdate(req.params.id,{paid:true},{new:true});res.json(p);});
app.get('/api/announcements',auth,async(req,res)=>res.json(await Announcement.find().sort({createdAt:-1})));
app.post('/api/announcements',auth,allow('Admin','HR','Manager'),async(req,res)=>res.status(201).json(await Announcement.create({...req.body,createdBy:req.user.name})));
app.get('/api/performance',auth,async(req,res)=>{const filter=req.user.role==='Employee'?{employee:req.user.id}:{};res.json(await Performance.find(filter).populate('employee','name department').sort({createdAt:-1}));});
app.post('/api/performance',auth,allow('Admin','HR','Manager'),async(req,res)=>res.status(201).json(await Performance.create({...req.body,reviewer:req.user.name})));
app.get('/api/shifts',auth,async(req,res)=>{const filter=req.user.role==='Employee'?{employee:req.user.id}:{};res.json(await Shift.find(filter).populate('employee','name department'));});
app.post('/api/shifts',auth,allow('Admin','HR','Manager'),async(req,res)=>res.status(201).json(await Shift.create(req.body)));
app.use((err,req,res,next)=>{console.error(err);res.status(500).json({message:'Server error'});});
export default app;
