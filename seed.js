require('dotenv').config();
const mongoose = require('mongoose');
const connectDB = require('./config/db');
const { DEFAULT_ROLE_PERMISSIONS, ROLES } = require('./config/permissions');

const User = require('./models/User');
const RolePermission = require('./models/RolePermission');
const AcademicSession = require('./models/AcademicSession');
const ClassRoom = require('./models/ClassRoom');
const Subject = require('./models/Subject');
const Teacher = require('./models/Teacher');
const Student = require('./models/Student');
const Staff = require('./models/Staff');
const Parent = require('./models/Parent');
const Attendance = require('./models/Attendance');
const Timetable = require('./models/Timetable');
const FeeStructure = require('./models/FeeStructure');
const FeeRecord = require('./models/FeeRecord');
const Exam = require('./models/Exam');
const ExamMark = require('./models/ExamMark');
const Homework = require('./models/Homework');
const Book = require('./models/Book');
const BookIssue = require('./models/BookIssue');
const Vehicle = require('./models/Vehicle');
const TransportRoute = require('./models/TransportRoute');
const SalaryRecord = require('./models/SalaryRecord');
const Complaint = require('./models/Complaint');
const AdmissionEnquiry = require('./models/AdmissionEnquiry');
const Notice = require('./models/Notice');
const InventoryItem = require('./models/InventoryItem');
const AccountTransaction = require('./models/AccountTransaction');
const SchoolEvent = require('./models/SchoolEvent');
const Settings = require('./models/Settings');
const SiteContent = require('./models/SiteContent');
const LeaveRequest = require('./models/LeaveRequest');
const EmailOtp = require('./models/EmailOtp');

const SHARED_PASSWORD = 'password123';

const TEACHER_PROFILES = [
  { employeeId: 'TCH-101', name: 'Dr. Ananya Sharma', email: 'teacher@school.edu', phone: '9876543210', gender: 'Female', qualification: 'Ph.D. Mathematics, B.Ed.', experienceYears: 12, specialization: 'Mathematics', basic: 45000, allow: 8000, ded: 2000, rating: 4.9 },
  { employeeId: 'TCH-102', name: 'Rajesh Verma', email: 'rajesh.verma@school.edu', phone: '9876543211', gender: 'Male', qualification: 'M.Sc. Physics, B.Ed.', experienceYears: 10, specialization: 'Physics & Science', basic: 42000, allow: 7000, ded: 1500, rating: 4.8 },
  { employeeId: 'TCH-103', name: 'Meera Nair', email: 'meera.nair@school.edu', phone: '9876543212', gender: 'Female', qualification: 'M.A. English, B.Ed.', experienceYears: 8, specialization: 'English Literature', basic: 38000, allow: 6000, ded: 1200, rating: 4.8 },
  { employeeId: 'TCH-104', name: 'Amitabh Joshi', email: 'amitabh.joshi@school.edu', phone: '9876543213', gender: 'Male', qualification: 'M.Sc. Chemistry, B.Ed.', experienceYears: 11, specialization: 'Chemistry', basic: 41000, allow: 6500, ded: 1500, rating: 4.7 },
  { employeeId: 'TCH-105', name: 'Sunita Kulkarni', email: 'sunita.kulkarni@school.edu', phone: '9876543214', gender: 'Female', qualification: 'M.Sc. Botany, B.Ed.', experienceYears: 9, specialization: 'Biology & EVS', basic: 39000, allow: 6000, ded: 1200, rating: 4.8 },
  { employeeId: 'TCH-106', name: 'Prakash Mishra', email: 'prakash.mishra@school.edu', phone: '9876543215', gender: 'Male', qualification: 'M.A. Hindi, B.Ed.', experienceYears: 14, specialization: 'Hindi & Sanskrit', basic: 37000, allow: 5500, ded: 1000, rating: 4.6 },
  { employeeId: 'TCH-107', name: 'Neha Agarwal', email: 'neha.agarwal@school.edu', phone: '9876543216', gender: 'Female', qualification: 'M.C.A., B.Ed.', experienceYears: 7, specialization: 'Computer Science & AI', basic: 40000, allow: 7000, ded: 1400, rating: 4.9 },
  { employeeId: 'TCH-108', name: 'Rohan Malhotra', email: 'rohan.malhotra@school.edu', phone: '9876543217', gender: 'Male', qualification: 'M.Com., B.Ed.', experienceYears: 9, specialization: 'Accountancy & Commerce', basic: 41000, allow: 6500, ded: 1400, rating: 4.7 },
  { employeeId: 'TCH-109', name: 'Kavita Deshmukh', email: 'kavita.deshmukh@school.edu', phone: '9876543218', gender: 'Female', qualification: 'M.A. Economics, B.Ed.', experienceYears: 8, specialization: 'Economics & Social Studies', basic: 38500, allow: 6000, ded: 1200, rating: 4.8 },
  { employeeId: 'TCH-110', name: 'Deepak Chaturvedi', email: 'deepak.chaturvedi@school.edu', phone: '9876543219', gender: 'Male', qualification: 'M.A. History, B.Ed.', experienceYears: 10, specialization: 'History & Civics', basic: 36500, allow: 5500, ded: 1000, rating: 4.6 },
  { employeeId: 'TCH-111', name: 'Pooja Saxena', email: 'pooja.saxena@school.edu', phone: '9876543220', gender: 'Female', qualification: 'B.El.Ed., Montessori Dip.', experienceYears: 6, specialization: 'Primary Foundations', basic: 32000, allow: 5000, ded: 1000, rating: 4.9 },
  { employeeId: 'TCH-112', name: 'Vikram Rathore', email: 'vikram.rathore@school.edu', phone: '9876543221', gender: 'Male', qualification: 'M.P.Ed., Yoga Certified', experienceYears: 8, specialization: 'Physical Education & Sports', basic: 34000, allow: 5000, ded: 1000, rating: 4.8 },
];

// 24 Unique Students across Class 1 to Class 12 (2 per class, distinct details for every single student)
const STUDENT_PROFILES = [
  { clsIdx: 0, sec: 'A', first: 'Aarav', last: 'Tiwari', gender: 'Male', dob: '2020-04-12', blood: 'O+', email: 'student@school.edu', phone: '9811100101', addr: 'Gomti Nagar, Lucknow', father: 'Suresh Tiwari', mother: 'Kavita Tiwari', pPhone: '9811111100', pEmail: 'parent@school.edu', occ: 'Civil Engineer', prev: 'Little Buds Playway' },
  { clsIdx: 0, sec: 'B', first: 'Anvi', last: 'Saxena', gender: 'Female', dob: '2020-07-19', blood: 'A+', email: 'anvi.saxena@student.edu', phone: '9811100102', addr: 'Indira Nagar, Lucknow', father: 'Manish Saxena', mother: 'Shalini Saxena', pPhone: '9811101102', pEmail: 'manish.saxena@mail.com', occ: 'Bank Manager', prev: 'Tiny Tots Nursery' },
  { clsIdx: 1, sec: 'A', first: 'Kabir', last: 'Khan', gender: 'Male', dob: '2019-02-10', blood: 'B+', email: 'kabir.khan@student.edu', phone: '9811100201', addr: 'Aliganj, Lucknow', father: 'Imran Khan', mother: 'Sana Khan', pPhone: '9811111100', pEmail: 'parent@school.edu', occ: 'Architect', prev: 'Kids Castle' },
  { clsIdx: 1, sec: 'B', first: 'Myra', last: 'Verma', gender: 'Female', dob: '2019-09-25', blood: 'AB+', email: 'myra.verma@student.edu', phone: '9811100202', addr: 'Hazratganj, Lucknow', father: 'Nitin Verma', mother: 'Ritu Verma', pPhone: '9811101202', pEmail: 'nitin.verma@mail.com', occ: 'Chartered Accountant', prev: 'Montessori House' },
  { clsIdx: 2, sec: 'A', first: 'Reyansh', last: 'Pandey', gender: 'Male', dob: '2018-05-14', blood: 'O-', email: 'reyansh.pandey@student.edu', phone: '9811100301', addr: 'Mahanagar, Lucknow', father: 'Alok Pandey', mother: 'Nidhi Pandey', pPhone: '9811101301', pEmail: 'alok.pandey@mail.com', occ: 'Software Architect', prev: 'Sunbeam Primary' },
  { clsIdx: 2, sec: 'B', first: 'Saanvi', last: 'Gupta', gender: 'Female', dob: '2018-11-03', blood: 'A+', email: 'saanvi.gupta@student.edu', phone: '9811100302', addr: 'Jankipuram, Lucknow', father: 'Rohit Gupta', mother: 'Meenakshi Gupta', pPhone: '9811101302', pEmail: 'rohit.gupta@mail.com', occ: 'Business Owner', prev: 'Bright Star Academy' },
  { clsIdx: 3, sec: 'A', first: 'Vivaan', last: 'Mishra', gender: 'Male', dob: '2017-03-28', blood: 'B+', email: 'vivaan.mishra@student.edu', phone: '9811100401', addr: 'Vikas Nagar, Lucknow', father: 'Deepak Mishra', mother: 'Priya Mishra', pPhone: '9811101401', pEmail: 'deepak.mishra@mail.com', occ: 'Senior Advocate', prev: 'City Public School' },
  { clsIdx: 3, sec: 'B', first: 'Ira', last: 'Bhatnagar', gender: 'Female', dob: '2017-08-16', blood: 'O+', email: 'ira.bhatnagar@student.edu', phone: '9811100402', addr: 'Ashiyana, Lucknow', father: 'Siddharth Bhatnagar', mother: 'Anjali Bhatnagar', pPhone: '9811101402', pEmail: 'siddharth.b@mail.com', occ: 'Professor', prev: 'St. Mary Primary' },
  { clsIdx: 4, sec: 'A', first: 'Aditya', last: 'Chauhan', gender: 'Male', dob: '2016-01-22', blood: 'A-', email: 'aditya.chauhan@student.edu', phone: '9811100501', addr: 'Rajajipuram, Lucknow', father: 'Rajendra Chauhan', mother: 'Seema Chauhan', pPhone: '9811101501', pEmail: 'rajendra.c@mail.com', occ: 'Government Officer', prev: 'Green Valley School' },
  { clsIdx: 4, sec: 'B', first: 'Pari', last: 'Srivastava', gender: 'Female', dob: '2016-06-30', blood: 'B+', email: 'pari.srivastava@student.edu', phone: '9811100502', addr: 'Chinhat, Lucknow', father: 'Vivek Srivastava', mother: 'Pooja Srivastava', pPhone: '9811101502', pEmail: 'vivek.sri@mail.com', occ: 'Pharmacist', prev: 'Lotus Academy' },
  { clsIdx: 5, sec: 'A', first: 'Arjun', last: 'Yadav', gender: 'Male', dob: '2015-04-09', blood: 'O+', email: 'arjun.yadav@student.edu', phone: '9811100601', addr: 'Alambagh, Lucknow', father: 'Mahendra Yadav', mother: 'Geeta Yadav', pPhone: '9811101601', pEmail: 'mahendra.y@mail.com', occ: 'Electrical Engineer', prev: 'Modern Public School' },
  { clsIdx: 5, sec: 'B', first: 'Zoya', last: 'Siddiqui', gender: 'Female', dob: '2015-10-12', blood: 'AB-', email: 'zoya.siddiqui@student.edu', phone: '9811100602', addr: 'Chowk, Lucknow', father: 'Tariq Siddiqui', mother: 'Farah Siddiqui', pPhone: '9811101602', pEmail: 'tariq.s@mail.com', occ: 'Surgeon', prev: 'La Martiniere Prep' },
  { clsIdx: 6, sec: 'A', first: 'Ishaan', last: 'Jain', gender: 'Male', dob: '2014-07-05', blood: 'A+', email: 'ishaan.jain@student.edu', phone: '9811100701', addr: 'Nirala Nagar, Lucknow', father: 'Pankaj Jain', mother: 'Swati Jain', pPhone: '9811101701', pEmail: 'pankaj.jain@mail.com', occ: 'Textile Exporter', prev: 'Springdale School' },
  { clsIdx: 6, sec: 'B', first: 'Kiara', last: 'Kapoor', gender: 'Female', dob: '2014-12-18', blood: 'O+', email: 'kiara.kapoor@student.edu', phone: '9811100702', addr: 'Gomti Nagar Ext, Lucknow', father: 'Gaurav Kapoor', mother: 'Neha Kapoor', pPhone: '9811101702', pEmail: 'gaurav.k@mail.com', occ: 'Airline Pilot', prev: 'Heritage Public School' },
  { clsIdx: 7, sec: 'A', first: 'Shaurya', last: 'Rastogi', gender: 'Male', dob: '2013-05-27', blood: 'B-', email: 'shaurya.rastogi@student.edu', phone: '9811100801', addr: 'Aminabad, Lucknow', father: 'Sanjay Rastogi', mother: 'Kiran Rastogi', pPhone: '9811101801', pEmail: 'sanjay.r@mail.com', occ: 'Jeweller', prev: 'Pioneer Academy' },
  { clsIdx: 7, sec: 'B', first: 'Navya', last: 'Dubey', gender: 'Female', dob: '2013-09-14', blood: 'A+', email: 'navya.dubey@student.edu', phone: '9811100802', addr: 'Sushant Golf City, Lucknow', father: 'Rakesh Dubey', mother: 'Sunaina Dubey', pPhone: '9811101802', pEmail: 'rakesh.d@mail.com', occ: 'Data Scientist', prev: 'Delhi Public Junior' },
  { clsIdx: 8, sec: 'A', first: 'Krish', last: 'Agarwal', gender: 'Male', dob: '2012-03-11', blood: 'O+', email: 'krish.agarwal@student.edu', phone: '9811100901', addr: 'Butler Colony, Lucknow', father: 'Anil Agarwal', mother: 'Madhu Agarwal', pPhone: '9811101901', pEmail: 'anil.ag@mail.com', occ: 'Industrialist', prev: 'Cathedral Junior' },
  { clsIdx: 8, sec: 'B', first: 'Rhea', last: 'Kulkarni', gender: 'Female', dob: '2012-11-29', blood: 'AB+', email: 'rhea.kulkarni@student.edu', phone: '9811100902', addr: 'Vibhuti Khand, Lucknow', father: 'Prashant Kulkarni', mother: 'Sneha Kulkarni', pPhone: '9811101902', pEmail: 'prashant.k@mail.com', occ: 'Telecom Director', prev: 'St. Xavier Junior' },
  { clsIdx: 9, sec: 'A', first: 'Diya', last: 'Singh', gender: 'Female', dob: '2011-08-22', blood: 'A+', email: 'diya.singh@student.edu', phone: '9811101001', addr: 'Indira Nagar, Lucknow', father: 'Manoj Singh', mother: 'Priya Singh', pPhone: '9811101000', pEmail: 'manoj.singh@mail.com', occ: 'Cardiologist', prev: 'Sunshine Academy' },
  { clsIdx: 9, sec: 'B', first: 'Devansh', last: 'Shukla', gender: 'Male', dob: '2011-01-17', blood: 'B+', email: 'devansh.shukla@student.edu', phone: '9811101002', addr: 'Kursi Road, Lucknow', father: 'Harish Shukla', mother: 'Vandana Shukla', pPhone: '9811102002', pEmail: 'harish.shukla@mail.com', occ: 'Mechanical Engineer', prev: 'Central Academy' },
  { clsIdx: 10, sec: 'A', first: 'Pranav', last: 'Awasthi', gender: 'Male', dob: '2010-06-08', blood: 'O+', email: 'pranav.awasthi@student.edu', phone: '9811101101', addr: 'Patrakar Puram, Lucknow', father: 'Ashish Awasthi', mother: 'Rashmi Awasthi', pPhone: '9811102101', pEmail: 'ashish.a@mail.com', occ: 'Journalist', prev: 'CMS Aliganj' },
  { clsIdx: 10, sec: 'B', first: 'Tanvi', last: 'Menon', gender: 'Female', dob: '2010-10-20', blood: 'A+', email: 'tanvi.menon@student.edu', phone: '9811101102', addr: 'Gomti Nagar, Lucknow', father: 'Ramesh Menon', mother: 'Lakshmi Menon', pPhone: '9811102102', pEmail: 'ramesh.m@mail.com', occ: 'Pediatrician', prev: 'Loreto Convent' },
  { clsIdx: 11, sec: 'A', first: 'Siddharth', last: 'Tripathi', gender: 'Male', dob: '2009-02-15', blood: 'B+', email: 'siddharth.tripathi@student.edu', phone: '9811101201', addr: 'Shaheed Path, Lucknow', father: 'Kamlesh Tripathi', mother: 'Archana Tripathi', pPhone: '9811102201', pEmail: 'kamlesh.t@mail.com', occ: 'Senior IAS Officer', prev: 'Modern School' },
  { clsIdx: 11, sec: 'B', first: 'Aanya', last: 'Bansal', gender: 'Female', dob: '2009-09-04', blood: 'O-', email: 'aanya.bansal@student.edu', phone: '9811101202', addr: 'Aashiana Sector K, Lucknow', father: 'Sandeep Bansal', mother: 'Monika Bansal', pPhone: '9811102202', pEmail: 'sandeep.b@mail.com', occ: 'Hospital Administrator', prev: 'Ryan International' },
];

const seed = async () => {
  await connectDB();

  console.log('Clearing previous data...');
  await Promise.all([
    User.deleteMany({}),
    RolePermission.deleteMany({}),
    AcademicSession.deleteMany({}),
    ClassRoom.deleteMany({}),
    Subject.deleteMany({}),
    Teacher.deleteMany({}),
    Student.deleteMany({}),
    Staff.deleteMany({}),
    Parent.deleteMany({}),
    Attendance.deleteMany({}),
    Timetable.deleteMany({}),
    FeeStructure.deleteMany({}),
    FeeRecord.deleteMany({}),
    Exam.deleteMany({}),
    ExamMark.deleteMany({}),
    Homework.deleteMany({}),
    Book.deleteMany({}),
    BookIssue.deleteMany({}),
    Vehicle.deleteMany({}),
    TransportRoute.deleteMany({}),
    SalaryRecord.deleteMany({}),
    Complaint.deleteMany({}),
    AdmissionEnquiry.deleteMany({}),
    Notice.deleteMany({}),
    InventoryItem.deleteMany({}),
    AccountTransaction.deleteMany({}),
    SchoolEvent.deleteMany({}),
    Settings.deleteMany({}),
    SiteContent.deleteMany({}),
    LeaveRequest.deleteMany({}),
    EmailOtp.deleteMany({}),
  ]);

  // 1. Role Permissions Matrix
  for (const role of ROLES) {
    await RolePermission.create({
      role,
      permissions: DEFAULT_ROLE_PERMISSIONS[role],
    });
  }

  // 2. Academic Sessions
  const session = await AcademicSession.create({
    name: '2026-2027',
    startDate: new Date('2026-04-01'),
    endDate: new Date('2027-03-31'),
    isActive: true,
  });
  await AcademicSession.create({
    name: '2027-2028',
    startDate: new Date('2027-04-01'),
    endDate: new Date('2028-03-31'),
    isActive: false,
  });

  // 3. Teachers (12 distinct educators)
  const createdTeachers = [];
  for (const tp of TEACHER_PROFILES) {
    const t = await Teacher.create({
      employeeId: tp.employeeId,
      name: tp.name,
      email: tp.email,
      phone: tp.phone,
      gender: tp.gender,
      qualification: tp.qualification,
      experienceYears: tp.experienceYears,
      specialization: tp.specialization,
      salaryConfig: { basicSalary: tp.basic, allowances: tp.allow, deductions: tp.ded },
      workloadHoursPerWeek: 22,
      performanceRating: tp.rating,
      status: 'Active',
    });
    createdTeachers.push(t);
  }

  // 4. Classes 1 to 12 (each with Section A & B)
  const createdClasses = [];
  for (let i = 1; i <= 12; i++) {
    const tA = createdTeachers[(i - 1) % createdTeachers.length];
    const tB = createdTeachers[i % createdTeachers.length];
    const c = await ClassRoom.create({
      name: `Class ${i}`,
      numericOrder: i,
      sessionId: session._id,
      sections: [
        { name: 'A', capacity: 40, roomNumber: `R-${100 + i * 2 - 1}`, classTeacherId: tA._id },
        { name: 'B', capacity: 40, roomNumber: `R-${100 + i * 2}`, classTeacherId: tB._id },
      ],
    });
    createdClasses.push(c);
  }

  // Link teachers to classes
  for (let i = 0; i < createdTeachers.length; i++) {
    const cls = createdClasses[i];
    createdTeachers[i].classTeacherOf = { classId: cls._id, sectionName: 'A' };
    createdTeachers[i].assignedClasses = [
      { classId: cls._id, sectionName: 'A' },
      { classId: createdClasses[(i + 1) % 12]._id, sectionName: 'B' },
    ];
  }

  // 5. Subjects across Classes 1 to 12
  const primaryMiddleClasses = createdClasses.slice(0, 8).map((c) => c._id); // Class 1-8
  const allClassIds = createdClasses.map((c) => c._id); // Class 1-12
  const seniorClasses = createdClasses.slice(8, 12).map((c) => c._id); // Class 9-12
  const higherSecondaryClasses = createdClasses.slice(10, 12).map((c) => c._id); // Class 11-12

  const subMath = await Subject.create({ name: 'Mathematics', code: 'MATH101', type: 'Theory', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: allClassIds, teacherIds: [createdTeachers[0]._id] });
  const subEng = await Subject.create({ name: 'English', code: 'ENG102', type: 'Theory', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: allClassIds, teacherIds: [createdTeachers[2]._id] });
  const subHindi = await Subject.create({ name: 'Hindi', code: 'HIN103', type: 'Theory', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: createdClasses.slice(0, 10).map((c) => c._id), teacherIds: [createdTeachers[5]._id] });
  const subSci = await Subject.create({ name: 'General Science', code: 'SCI104', type: 'Both', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: createdClasses.slice(0, 10).map((c) => c._id), teacherIds: [createdTeachers[1]._id, createdTeachers[4]._id] });
  const subSst = await Subject.create({ name: 'Social Studies', code: 'SST105', type: 'Theory', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: createdClasses.slice(2, 10).map((c) => c._id), teacherIds: [createdTeachers[9]._id] });
  const subComp = await Subject.create({ name: 'Computer Science & AI', code: 'CS106', type: 'Practical', category: 'Optional', maxMarks: 100, passingMarks: 33, classIds: allClassIds, teacherIds: [createdTeachers[6]._id] });
  const subPhy = await Subject.create({ name: 'Physics', code: 'PHY201', type: 'Both', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: seniorClasses, teacherIds: [createdTeachers[1]._id] });
  const subChem = await Subject.create({ name: 'Chemistry', code: 'CHEM202', type: 'Both', category: 'Compulsory', maxMarks: 100, passingMarks: 33, classIds: seniorClasses, teacherIds: [createdTeachers[3]._id] });
  const subBio = await Subject.create({ name: 'Biology', code: 'BIO203', type: 'Both', category: 'Optional', maxMarks: 100, passingMarks: 33, classIds: seniorClasses, teacherIds: [createdTeachers[4]._id] });
  const subAcc = await Subject.create({ name: 'Accountancy', code: 'ACC301', type: 'Theory', category: 'Optional', maxMarks: 100, passingMarks: 33, classIds: higherSecondaryClasses, teacherIds: [createdTeachers[7]._id] });
  const subEco = await Subject.create({ name: 'Economics', code: 'ECO302', type: 'Theory', category: 'Optional', maxMarks: 100, passingMarks: 33, classIds: higherSecondaryClasses, teacherIds: [createdTeachers[8]._id] });

  createdTeachers[0].assignedSubjects = [subMath._id];
  createdTeachers[1].assignedSubjects = [subSci._id, subPhy._id];
  createdTeachers[2].assignedSubjects = [subEng._id];
  createdTeachers[3].assignedSubjects = [subChem._id];
  createdTeachers[4].assignedSubjects = [subSci._id, subBio._id];
  createdTeachers[5].assignedSubjects = [subHindi._id];
  createdTeachers[6].assignedSubjects = [subComp._id];
  createdTeachers[7].assignedSubjects = [subAcc._id];
  createdTeachers[8].assignedSubjects = [subEco._id];
  createdTeachers[9].assignedSubjects = [subSst._id];
  createdTeachers[10].assignedSubjects = [subEng._id, subMath._id];
  createdTeachers[11].assignedSubjects = [subSci._id];
  await Promise.all(createdTeachers.map((t) => t.save()));

  // 6. Students (24 unique students across Class 1 to Class 12) + Parents
  const createdStudents = [];
  const parentMap = new Map();

  for (let i = 0; i < STUDENT_PROFILES.length; i++) {
    const sp = STUDENT_PROFILES[i];
    const cls = createdClasses[sp.clsIdx];
    const admNo = `ADM-2026-${String(i + 1).padStart(3, '0')}`;
    const rollNo = String(101 + i);

    const st = await Student.create({
      admissionNo: admNo,
      rollNo,
      firstName: sp.first,
      lastName: sp.last,
      gender: sp.gender,
      dob: new Date(sp.dob),
      bloodGroup: sp.blood,
      email: sp.email,
      phone: sp.phone,
      address: sp.addr,
      classId: cls._id,
      sectionName: sp.sec,
      sessionId: session._id,
      status: 'Active',
      parentDetails: {
        fatherName: sp.father,
        motherName: sp.mother,
        guardianName: sp.father,
        phone: sp.pPhone,
        email: sp.pEmail,
        occupation: sp.occ,
      },
      emergencyContact: { name: sp.mother, relation: 'Mother', phone: sp.pPhone },
      previousSchool: {
        schoolName: sp.prev,
        lastClass: sp.clsIdx === 0 ? 'UKG' : `Class ${sp.clsIdx}`,
        tcNumber: `OLD-${500 + i}`,
        marksPercent: `${82 + (i % 15)}%`,
      },
    });
    createdStudents.push(st);

    if (!parentMap.has(sp.pEmail)) {
      parentMap.set(sp.pEmail, {
        name: sp.father,
        email: sp.pEmail,
        phone: sp.pPhone,
        address: sp.addr,
        occupation: sp.occ,
        childrenIds: [st._id],
      });
    } else {
      parentMap.get(sp.pEmail).childrenIds.push(st._id);
    }
  }

  const createdParents = [];
  for (const [, pData] of parentMap.entries()) {
    const pDoc = await Parent.create({
      ...pData,
      messages: [
        {
          senderRole: 'Teacher',
          senderName: 'Dr. Ananya Sharma',
          teacherName: 'Dr. Ananya Sharma',
          message: 'Student is showing consistent progress in class activities and homework.',
        },
      ],
    });
    createdParents.push(pDoc);
  }

  // 7. Non-teaching Staff
  const staff1 = await Staff.create({
    employeeId: 'STF-201',
    name: 'Ramesh Kumar',
    roleType: 'Peon',
    phone: '9822222201',
    shift: 'Morning (07:00 AM - 03:00 PM)',
    dutyArea: 'Admin Block & Principal Office',
    duties: [{ title: 'Circular Distribution', schedule: 'Daily 09:00 AM', status: 'Completed' }],
    salaryConfig: { basicSalary: 14000, allowances: 2000, deductions: 300 },
  });
  const staff2 = await Staff.create({
    employeeId: 'STF-202',
    name: 'Bahadur Singh',
    roleType: 'Chowkidar',
    phone: '9822222202',
    shift: 'Night (08:00 PM - 06:00 AM)',
    dutyArea: 'Main Gate & Campus Perimeter',
    duties: [{ title: 'Night Gate Security Check', schedule: 'Every 2 Hours', status: 'In Progress' }],
    salaryConfig: { basicSalary: 15500, allowances: 2500, deductions: 400 },
  });
  const staff3 = await Staff.create({
    employeeId: 'STF-203',
    name: 'Mahesh Yadav',
    roleType: 'Driver',
    phone: '9822222203',
    shift: 'Morning & Afternoon',
    dutyArea: 'Route 1 - Gomti Nagar Bus',
    salaryConfig: { basicSalary: 18000, allowances: 3000, deductions: 500 },
  });
  const staff4 = await Staff.create({
    employeeId: 'STF-204',
    name: 'Suresh Pal',
    roleType: 'Driver',
    phone: '9822222204',
    shift: 'Morning & Afternoon',
    dutyArea: 'Route 2 - Indira Nagar & Aliganj Bus',
    salaryConfig: { basicSalary: 18000, allowances: 3000, deductions: 500 },
  });

  // 8. Users for ALL Roles, ALL 12 Teachers, ALL 24 Students, & Primary Parents
  const superAdminUser = {
    name: 'Super Admin',
    email: 'pranjalmishra6419@gmail.com',
    role: 'Super Admin',
    password: 'pranjal@123',
    status: 'Active',
  };
  await User.create(superAdminUser);

  const adminUsers = [
    { name: 'Principal Admin', email: 'admin@school.edu', role: 'Admin' },
    { name: 'Campus Manager', email: 'manager@school.edu', role: 'Manager' },
    { name: 'Chief Accountant', email: 'accountant@school.edu', role: 'Accountant' },
    { name: 'Head Librarian', email: 'librarian@school.edu', role: 'Librarian' },
    { name: 'Front Desk Receptionist', email: 'receptionist@school.edu', role: 'Receptionist' },
    { name: 'Ramesh Kumar', email: 'peon@school.edu', role: 'Peon', linkedProfileId: staff1._id, linkedModel: 'Staff' },
    { name: 'Bahadur Singh', email: 'chowkidar@school.edu', role: 'Chowkidar', linkedProfileId: staff2._id, linkedModel: 'Staff' },
  ];
  for (const u of adminUsers) {
    await User.create({ ...u, password: SHARED_PASSWORD, status: 'Active' });
  }
  for (const t of createdTeachers) {
    await User.create({
      name: t.name,
      email: t.email,
      phone: t.phone,
      password: SHARED_PASSWORD,
      role: 'Teacher',
      status: 'Active',
      linkedProfileId: t._id,
      linkedModel: 'Teacher',
    });
  }
  for (const st of createdStudents) {
    await User.create({
      name: `${st.firstName} ${st.lastName}`.trim(),
      email: st.email,
      phone: st.phone,
      password: SHARED_PASSWORD,
      role: 'Student',
      status: 'Active',
      linkedProfileId: st._id,
      linkedModel: 'Student',
    });
  }
  for (const p of createdParents) {
    await User.create({
      name: p.name,
      email: p.email,
      phone: p.phone,
      password: SHARED_PASSWORD,
      role: 'Parent',
      status: 'Active',
      linkedProfileId: p._id,
      linkedModel: 'Parent',
    });
  }

  // 9. Attendance (5 recent days for all 24 students + teachers + staff)
  const attDocs = [];
  for (let d = 0; d < 5; d++) {
    const dt = new Date(Date.now() - d * 86400000).toISOString().split('T')[0];
    createdStudents.forEach((st, idx) => {
      const statusPool = ['Present', 'Present', 'Present', 'Present', 'Late', 'Absent'];
      const status = statusPool[(idx + d) % statusPool.length];
      attDocs.push({
        date: dt,
        targetType: 'Student',
        targetId: st._id,
        targetName: `${st.firstName} ${st.lastName}`,
        classId: st.classId,
        sectionName: st.sectionName,
        status,
        lateTime: status === 'Late' ? '08:20' : '',
        remarks: status === 'Absent' ? 'Parent informed' : '',
        source: (idx + d) % 2 === 0 ? 'Biometric' : 'Manual',
      });
    });
    createdTeachers.forEach((t, idx) => {
      attDocs.push({
        date: dt,
        targetType: 'Teacher',
        targetId: t._id,
        targetName: t.name,
        status: (idx + d) % 11 === 0 ? 'Leave' : 'Present',
        source: 'Biometric',
      });
    });
    [staff1, staff2, staff3, staff4].forEach((sf) => {
      attDocs.push({
        date: dt,
        targetType: 'Staff',
        targetId: sf._id,
        targetName: sf.name,
        status: 'Present',
        source: 'Manual',
      });
    });
  }
  await Attendance.insertMany(attDocs);

  // 10. Timetable for ALL 12 classes (Monday)
  for (let i = 0; i < createdClasses.length; i++) {
    const cls = createdClasses[i];
    await Timetable.create({
      classId: cls._id,
      sectionName: 'A',
      day: 'Monday',
      sessionId: session._id,
      periods: [
        { periodNo: 1, startTime: '08:00', endTime: '08:45', type: 'Class', subjectId: subMath._id, teacherId: createdTeachers[0]._id, room: cls.sections[0].roomNumber },
        { periodNo: 2, startTime: '08:45', endTime: '09:30', type: 'Class', subjectId: i >= 8 ? subPhy._id : subSci._id, teacherId: createdTeachers[1]._id, room: cls.sections[0].roomNumber },
        { periodNo: 3, startTime: '09:30', endTime: '09:50', type: 'Break', label: 'Morning Break' },
        { periodNo: 4, startTime: '09:50', endTime: '10:35', type: 'Class', subjectId: subEng._id, teacherId: createdTeachers[2]._id, room: cls.sections[0].roomNumber },
        { periodNo: 5, startTime: '10:35', endTime: '11:15', type: 'Lunch', label: 'Lunch Break' },
        { periodNo: 6, startTime: '11:15', endTime: '12:00', type: 'Class', subjectId: subComp._id, teacherId: createdTeachers[6]._id, room: 'Computer Lab' },
      ],
    });
  }

  // 11. Fee Structures (Class 1-12) & Individual Fee Records for ALL 24 Students
  let totalFeeCollected = 0;
  for (let i = 0; i < createdClasses.length; i++) {
    const feeAmt = 2800 + i * 250; // Class 1: 2800 -> Class 12: 5550
    await FeeStructure.create({
      title: `${createdClasses[i].name} Monthly Tuition Fee`,
      feeType: 'Monthly',
      classId: createdClasses[i]._id,
      sessionId: session._id,
      amount: feeAmt,
      lateFinePerDay: 25,
    });
  }

  for (let i = 0; i < createdStudents.length; i++) {
    const st = createdStudents[i];
    const clsOrder = Math.floor(i / 2);
    const baseFee = 2800 + clsOrder * 250;
    const isPaid = i % 3 === 0;
    const isPartial = i % 3 === 1;
    const paidAmount = isPaid ? baseFee : isPartial ? Math.round(baseFee / 2) : 0;
    const pendingAmount = baseFee - paidAmount;
    totalFeeCollected += paidAmount;

    await FeeRecord.create({
      studentId: st._id,
      classId: st.classId,
      sessionId: session._id,
      title: 'Tuition Fee - April 2026',
      feeType: 'Monthly',
      month: '2026-04',
      amount: baseFee,
      discount: 0,
      lateFine: 0,
      netAmount: baseFee,
      paidAmount,
      pendingAmount,
      dueDate: isPaid || isPartial ? new Date('2026-04-10') : new Date(Date.now() - 5 * 86400000),
      status: isPaid ? 'Paid' : isPartial ? 'Partial' : 'Pending',
      payments:
        paidAmount > 0
          ? [{ receiptNo: `RCP-${1001 + i}`, amount: paidAmount, method: i % 2 === 0 ? 'Online Gateway' : 'UPI', collectedBy: 'Admin' }]
          : [],
    });
  }

  await AccountTransaction.insertMany([
    { type: 'Income', category: 'Fee Income', title: 'April Tuition Collection (Classes 1-12)', amount: totalFeeCollected, referenceNo: 'RCP-BATCH-01', recordedBy: 'Accountant' },
    { type: 'Expense', category: 'Electricity Bills', title: 'Main Campus Electricity Bill', amount: 24500, referenceNo: 'BILL-902', recordedBy: 'Accountant' },
    { type: 'Expense', category: 'Stationery Expenses', title: 'Exam Answer Sheets & Lab Consumables', amount: 8400, referenceNo: 'STN-301', recordedBy: 'Admin' },
  ]);

  // 12. Exams & Marks across Classes 1-12
  const exam = await Exam.create({
    name: 'Unit Test - I (2026)',
    examType: 'Unit Test',
    sessionId: session._id,
    classIds: allClassIds,
    startDate: new Date(Date.now() + 7 * 86400000),
    endDate: new Date(Date.now() + 14 * 86400000),
    published: true,
    schedule: [
      { classId: createdClasses[9]._id, subjectId: subMath._id, date: new Date(Date.now() + 7 * 86400000), startTime: '09:00', endTime: '11:00', room: 'Hall A', maxMarks: 100, passingMarks: 33 },
    ],
  });

  const markEntries = [];
  createdStudents.forEach((st, idx) => {
    markEntries.push(
      { examId: exam._id, studentId: st._id, classId: st.classId, sectionName: st.sectionName, subjectId: subMath._id, marksObtained: 72 + (idx % 25), maxMarks: 100, passingMarks: 33 },
      { examId: exam._id, studentId: st._id, classId: st.classId, sectionName: st.sectionName, subjectId: subEng._id, marksObtained: 75 + ((idx * 3) % 22), maxMarks: 100, passingMarks: 33 },
      { examId: exam._id, studentId: st._id, classId: st.classId, sectionName: st.sectionName, subjectId: subComp._id, marksObtained: 80 + ((idx * 2) % 19), maxMarks: 100, passingMarks: 33 }
    );
  });
  await ExamMark.insertMany(markEntries);

  // 13. Library
  const b1 = await Book.create({ title: 'Concepts of Physics Vol. 1', author: 'H.C. Verma', isbn: '978-8177091878', bookCode: 'LIB-1001', category: 'Science', totalCopies: 15, availableCopies: 13, shelfLocation: 'Rack B-2', price: 450 });
  const b2 = await Book.create({ title: 'Wren & Martin English Grammar', author: 'P.C. Wren', isbn: '978-9352530144', bookCode: 'LIB-1002', category: 'Languages', totalCopies: 20, availableCopies: 19, shelfLocation: 'Rack A-1', price: 320 });
  await BookIssue.create({ bookId: b1._id, borrowerType: 'Student', borrowerId: createdStudents[0]._id, borrowerName: `${createdStudents[0].firstName} ${createdStudents[0].lastName}`, dueDate: new Date(Date.now() + 10 * 86400000), status: 'Issued' });
  await BookIssue.create({ bookId: b2._id, borrowerType: 'Student', borrowerId: createdStudents[18]._id, borrowerName: `${createdStudents[18].firstName} ${createdStudents[18].lastName}`, dueDate: new Date(Date.now() + 8 * 86400000), status: 'Issued' });

  // 14. Transport
  const veh1 = await Vehicle.create({ vehicleNumber: 'UP-32-AB-4501', type: 'AC School Bus', capacity: 42, driverId: staff3._id, driverName: staff3.name, driverPhone: staff3.phone, status: 'Active' });
  const veh2 = await Vehicle.create({ vehicleNumber: 'UP-32-CD-7820', type: 'AC School Bus', capacity: 40, driverId: staff4._id, driverName: staff4.name, driverPhone: staff4.phone, status: 'Active' });
  await TransportRoute.create({
    routeName: 'Gomti Nagar Express',
    vehicleId: veh1._id,
    stops: [
      { stopName: 'Patrakar Puram', pickupTime: '07:10 AM', dropTime: '02:20 PM', monthlyFee: 1200 },
      { stopName: 'Husariya Chauraha', pickupTime: '07:25 AM', dropTime: '02:05 PM', monthlyFee: 1000 },
    ],
    assignedStudents: [
      { studentId: createdStudents[0]._id, stopName: 'Patrakar Puram' },
      { studentId: createdStudents[20]._id, stopName: 'Patrakar Puram' },
    ],
  });
  await TransportRoute.create({
    routeName: 'Indira Nagar & Aliganj Route',
    vehicleId: veh2._id,
    stops: [
      { stopName: 'Munshi Pulia', pickupTime: '07:05 AM', dropTime: '02:30 PM', monthlyFee: 1200 },
      { stopName: 'Aliganj Sector H', pickupTime: '07:20 AM', dropTime: '02:15 PM', monthlyFee: 1100 },
    ],
    assignedStudents: [
      { studentId: createdStudents[1]._id, stopName: 'Munshi Pulia' },
      { studentId: createdStudents[2]._id, stopName: 'Aliganj Sector H' },
    ],
  });

  // 15. Homework across wings, Complaints, Admissions, Notices, Inventory, Events, Salary
  await Homework.insertMany([
    { title: 'Number Bonds & Addition Practice', description: 'Complete Worksheet 3 in Maths notebook.', classId: createdClasses[0]._id, sectionName: 'A', subjectId: subMath._id, teacherId: createdTeachers[10]._id, dueDate: new Date(Date.now() + 3 * 86400000) },
    { title: 'Parts of a Plant Diagram', description: 'Draw and label a neat diagram of a flowering plant.', classId: createdClasses[4]._id, sectionName: 'A', subjectId: subSci._id, teacherId: createdTeachers[4]._id, dueDate: new Date(Date.now() + 3 * 86400000) },
    { title: 'Quadratic Equations Practice Set', description: 'Solve Exercise 4.2 questions 1 to 10.', classId: createdClasses[9]._id, sectionName: 'A', subjectId: subMath._id, teacherId: createdTeachers[0]._id, dueDate: new Date(Date.now() + 3 * 86400000) },
    { title: 'Electromagnetism Lab Report', description: 'Write observations from Faraday coil experiment.', classId: createdClasses[11]._id, sectionName: 'A', subjectId: subPhy._id, teacherId: createdTeachers[1]._id, dueDate: new Date(Date.now() + 4 * 86400000) },
  ]);

  await Complaint.create({
    complainantName: 'Suresh Tiwari',
    complainantRole: 'Parent',
    targetType: 'General',
    subject: 'Bus Stop Timing Adjustment',
    description: 'Requesting pickup time at Patrakar Puram by 07:15 AM.',
    status: 'Pending',
  });

  await AdmissionEnquiry.create({
    type: 'Enquiry',
    studentName: 'Vihaan Gupta',
    parentName: 'Alok Gupta',
    phone: '9833333301',
    email: 'alok.gupta@mail.com',
    sessionName: '2027-2028',
    applyingClass: 'Class 2',
    previousSchool: 'Little Flower School',
    status: 'New',
  });

  await Notice.insertMany([
    { title: 'Admissions Open for Academic Session 2027-28', message: 'Online registrations are open from Class 1 to Class 12. Verify your email via OTP on our website to apply.', audience: 'All', category: 'Notice', publishedOnWebsite: true, createdBy: 'Principal Admin' },
    { title: 'Parent-Teacher Meeting Schedule', message: 'PTM for Classes 1 to 12 will be held this Saturday from 9:00 AM to 1:00 PM.', audience: 'Parent', category: 'Event', publishedOnWebsite: true, createdBy: 'Principal Admin' },
    { title: 'Unit Test - I Timetable Published', message: 'Students can view their upcoming Unit Test schedule and prepare accordingly.', audience: 'Student', category: 'Notice', publishedOnWebsite: false, createdBy: 'Principal Admin' },
  ]);

  await InventoryItem.create({ name: 'Classroom Dual Desks', category: 'Furniture', totalQty: 320, availableQty: 310, damagedQty: 10, unitPrice: 2800, location: 'Academic Block' });

  await SchoolEvent.create({
    title: 'Annual Science & Robotics Exhibition',
    category: 'Academic',
    startDate: new Date(Date.now() + 12 * 86400000),
    venue: 'Main Auditorium',
    description: 'Showcasing student innovation in AI, Robotics, and Sustainable Energy across Classes 1-12.',
    registrationRequired: true,
    showOnWebsite: true,
  });

  // 16. Settings & Dynamic Website CMS (wired with generated photos)
  await Settings.create({
    schoolName: 'Global Montessori & Public School',
    schoolMotto: 'Jai Jagat • Holistic Values-Based Education',
    address: '12 Knowledge Park, Station Road, Lucknow, Uttar Pradesh',
    phone: '+91 522 263 8606',
    email: 'info@gmpseducation.org',
    website: 'https://gmpseducation.org',
    activeSessionName: '2026-2027',
  });

  await SiteContent.create({
    heroSlides: [
      { title: 'Nurturing Global Citizens & Academic Excellence', subtitle: 'A holistic learning ecosystem from Class 1 to Class 12 blending moral values, modern STEM laboratories, and global vision.', ctaText: 'Apply for Admission', ctaLink: '/registration', imageUrl: '/uploads/campus-hero.jpg', order: 1 },
      { title: 'Empowering Young Minds for Tomorrow', subtitle: 'Structured primary, middle, and senior secondary pathways with caring educators.', ctaText: 'Explore Academics', ctaLink: '/academics', imageUrl: '/uploads/stem-lab.jpg', order: 2 },
    ],
    about: {
      title: 'Excellence in Education, Rooted in Values',
      mission: 'To inspire every child to become a compassionate, confident, and lifelong learner guided by global unity.',
      vision: 'Building a safer, smarter world where each student achieves intellectual, spiritual, and social excellence.',
      founderName: 'Founder & Visionary',
      founderMessage: 'Education is the most powerful foundation for world unity, character building, and scientific temper.',
      founderPhoto: '/uploads/campus-hero.jpg',
      principalName: 'Dr. Principal',
      principalMessage: 'We welcome students into a safe, dynamic, and joyful campus where curiosity thrives.',
      principalPhoto: '/uploads/principal-portrait.jpg',
    },
    academicStages: [
      { title: 'Pre-Primary Years', ageGroup: 'Ages 3 – 5 (Montessori & KG)', description: 'Play-way discovery, sensory Montessori tools, phonics, music, and joyful foundational habits.', imageUrl: '/uploads/montessori-class.jpg' },
      { title: 'Primary Years', ageGroup: 'Classes I – V', description: 'Strong literacy, numeracy, environmental awareness, coding basics, and creative arts.', imageUrl: '/uploads/school-library.jpg' },
      { title: 'Junior Years', ageGroup: 'Classes VI – VIII', description: 'Conceptual depth in Sciences, Mathematics, Languages, Robotics, and collaborative projects.', imageUrl: '/uploads/stem-lab.jpg' },
      { title: 'Senior & Cambridge Wing', ageGroup: 'Classes IX – XII', description: 'Board exam mastery, olympiad mentoring, career counselling, and specialized Science/Commerce/Humanities labs.', imageUrl: '/uploads/sports-campus.jpg' },
    ],
    campuses: [
      { name: 'Main Knowledge Park Campus', address: '12 Knowledge Park, Station Road, Lucknow', phone: '+91 522 263 8606', email: 'maincampus@gmpseducation.org', imageUrl: '/uploads/campus-hero.jpg', description: 'Smart classrooms, Olympic-size sports complex, robotics lab, and 1,200-seat auditorium.' },
      { name: 'Gomti Nagar Extension Campus', address: 'Sector 4, Gomti Nagar Extension, Lucknow', phone: '+91 522 263 8610', email: 'gomtinagar@gmpseducation.org', imageUrl: '/uploads/sports-campus.jpg', description: 'Dedicated Cambridge wing, digital library, and green eco-friendly campus.' },
    ],
    gallery: [
      { title: 'Main Academic Campus & Lawns', category: 'Campus', imageUrl: '/uploads/campus-hero.jpg' },
      { title: 'STEM, Robotics & Computer Lab', category: 'Academics', imageUrl: '/uploads/stem-lab.jpg' },
      { title: 'Montessori Pre-Primary Discovery Room', category: 'Classrooms', imageUrl: '/uploads/montessori-class.jpg' },
      { title: 'Central Library & Reading Commons', category: 'Library', imageUrl: '/uploads/school-library.jpg' },
      { title: 'Sports Ground & Athletics Complex', category: 'Sports', imageUrl: '/uploads/sports-campus.jpg' },
    ],
    testimonials: [
      { name: 'Suresh Tiwari', role: 'Parent of Class 1 Student', quote: 'The transparency of the ERP portal and the personal attention teachers give each child is unmatched.', photoUrl: '' },
      { name: 'Dr. Manoj Singh', role: 'Parent of Class 10 Student', quote: 'Balanced focus on academics, sports, and values makes this school truly special.', photoUrl: '' },
    ],
    careers: [
      { title: 'PGT Mathematics & Physics', department: 'Senior Secondary', type: 'Full-Time', description: 'M.Sc. with B.Ed. and minimum 3 years of CBSE/ICSE teaching experience.', isActive: true },
      { title: 'Montessori Trained Educator', department: 'Pre-Primary', type: 'Full-Time', description: 'Passionate early-years educator fluent in activity-based learning.', isActive: true },
    ],
    highlights: [
      { label: 'Board Pass Record', value: '100%' },
      { label: 'Smart Classrooms', value: '85+' },
      { label: 'Clubs & Societies', value: '30+' },
      { label: 'Years of Legacy', value: '25+' },
    ],
    socialLinks: {
      facebook: 'https://facebook.com',
      instagram: 'https://instagram.com',
      youtube: 'https://youtube.com',
      twitter: 'https://twitter.com',
    },
  });

  console.log('Seed completed successfully! Classes 1-12, 12 Teachers, 24 unique Students, Parents & ERP data loaded.');
  console.log(`All users share password: ${SHARED_PASSWORD}`);
  process.exit(0);
};

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
