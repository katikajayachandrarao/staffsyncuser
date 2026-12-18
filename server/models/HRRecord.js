import mongoose from 'mongoose';
const HRRecordSchema=new mongoose.Schema({
 type:{type:String,required:true,index:true,enum:['employees','attendance','leaves','payroll','departments','shifts','performance','announcements']},
 name:String,email:String,department:String,designation:String,employeeName:String,date:String,checkIn:String,checkOut:String,status:String,leaveType:String,fromDate:String,toDate:String,reason:String,month:String,basicSalary:Number,allowances:Number,deductions:Number,manager:String,description:String,shiftName:String,startTime:String,endTime:String,workDays:String,reviewPeriod:String,rating:String,comments:String,title:String,message:String,audience:String,createdBy:{type:mongoose.Schema.Types.ObjectId,ref:'User'}
},{timestamps:true,strict:true});
export default mongoose.model('HRRecord',HRRecordSchema);
