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
  ]);

  // 1. Role Permissions Matrix
  for (const role of ROLES) {
    await RolePermission.create({
      role,
      permissions: DEFAULT_ROLE_PERMISSIONS[role],
    });
  }

  // 2. Academic Session
  const session = await AcademicSession.create({
    name: '2026-2027',
    startDate: new Date('2026-04-01'),
    endDate: new Date('2027-03-31'),
    isActive: true,
  });

  // 3. Teachers
  const t1 = await Teacher.create({
    employeeId: 'TCH-101',
    name: 'Dr. Ananya Sharma',
    email: 'ananya.sharma@school.edu',
    phone: '9876543210',
    gender: 'Female',
    qualification: 'Ph.D. Mathematics, B.Ed.',
    experienceYears: 12,
    specialization: 'Mathematics',
    salaryConfig: { basicSalary: 45000, allowances: 8000, deductions: 2000 },
    workloadHoursPerWeek: 24,
    performanceRating: 4.9,
  });
  const t2 = await Teacher.create({
    employeeId: 'TCH-102',
    name: 'Rajesh Verma',
    email: 'rajesh.verma@school.edu',
    phone: '9876543211',
    gender: 'Male',
    qualification: 'M.Sc. Physics, B.Ed.',
    experienceYears: 9,
    specialization: 'Science & Physics',
    salaryConfig: { basicSalary: 40000, allowances: 7000, deductions: 1500 },
    workloadHoursPerWeek: 22,
    performanceRating: 4.7,
  });
  const t3 = await Teacher.create({
    employeeId: 'TCH-103',
    name: 'Meera Nair',
    email: 'meera.nair@school.edu',
    phone: '9876543212',
    gender: 'Female',
    qualification: 'M.A. English, B.Ed.',
    experienceYears: 7,
    specialization: 'English Literature',
    salaryConfig: { basicSalary: 36000, allowances: 6000, deductions: 1200 },
    workloadHoursPerWeek: 20,
    performanceRating: 4.8,
  });

  // 4. Classes (Class 1, Class 2, Class 3, Class 10)
  const classNames = [
    { name: 'Class 1', order: 1 },
    { name: 'Class 2', order: 2 },
    { name: 'Class 3', order: 3 },
    { name: 'Class 10', order: 10 },
  ];
  const createdClasses = [];
  for (let i = 0; i < classNames.length; i++) {
    const c = await ClassRoom.create({
      name: classNames[i].name,
      numericOrder: classNames[i].order,
      sessionId: session._id,
      sections: [
        { name: 'A', capacity: 40, roomNumber: `R-${101 + i * 2}`, classTeacherId: i === 0 ? t1._id : t2._id },
        { name: 'B', capacity: 40, roomNumber: `R-${102 + i * 2}`, classTeacherId: t3._id },
      ],
    });
    createdClasses.push(c);
  }

  t1.classTeacherOf = { classId: createdClasses[0]._id, sectionName: 'A' };
  t1.assignedClasses = [{ classId: createdClasses[0]._id, sectionName: 'A' }, { classId: createdClasses[3]._id, sectionName: 'A' }];
  await t1.save();

  // 5. Subjects
  const subMath = await Subject.create({
    name: 'Mathematics',
    code: 'MATH101',
    type: 'Theory',
    category: 'Compulsory',
    maxMarks: 100,
    passingMarks: 33,
    classIds: createdClasses.map((c) => c._id),
    teacherIds: [t1._id],
  });
  const subSci = await Subject.create({
    name: 'Science',
    code: 'SCI102',
    type: 'Both',
    category: 'Compulsory',
    maxMarks: 100,
    passingMarks: 33,
    classIds: createdClasses.map((c) => c._id),
    teacherIds: [t2._id],
  });
  const subEng = await Subject.create({
    name: 'English',
    code: 'ENG103',
    type: 'Theory',
    category: 'Compulsory',
    maxMarks: 100,
    passingMarks: 33,
    classIds: createdClasses.map((c) => c._id),
    teacherIds: [t3._id],
  });
  const subComp = await Subject.create({
    name: 'Computer Science',
    code: 'CS104',
    type: 'Practical',
    category: 'Optional',
    maxMarks: 100,
    passingMarks: 33,
    classIds: [createdClasses[3]._id],
    teacherIds: [t2._id],
  });

  t1.assignedSubjects = [subMath._id];
  t2.assignedSubjects = [subSci._id, subComp._id];
  t3.assignedSubjects = [subEng._id];
  await Promise.all([t1.save(), t2.save(), t3.save()]);

  // 6. Students & Parents
  const st1 = await Student.create({
    admissionNo: 'ADM-2026-001',
    rollNo: '101',
    firstName: 'Aarav',
    lastName: 'Tiwari',
    gender: 'Male',
    dob: new Date('2011-05-14'),
    bloodGroup: 'O+',
    email: 'aarav.tiwari@student.edu',
    phone: '9811111101',
    address: 'Gomti Nagar, Lucknow',
    classId: createdClasses[3]._id,
    sectionName: 'A',
    sessionId: session._id,
    status: 'Active',
    parentDetails: {
      fatherName: 'Suresh Tiwari',
      motherName: 'Kavita Tiwari',
      phone: '9811111100',
      email: 'parent@school.edu',
      occupation: 'Civil Engineer',
    },
    emergencyContact: { name: 'Kavita Tiwari', relation: 'Mother', phone: '9811111102' },
    previousSchool: { schoolName: 'Sunshine Academy', lastClass: 'Class 9', tcNumber: 'OLD-884', marksPercent: '89%' },
  });

  const st2 = await Student.create({
    admissionNo: 'ADM-2026-002',
    rollNo: '102',
    firstName: 'Diya',
    lastName: 'Singh',
    gender: 'Female',
    dob: new Date('2011-08-22'),
    bloodGroup: 'A+',
    email: 'diya.singh@student.edu',
    phone: '9811111103',
    address: 'Indira Nagar, Lucknow',
    classId: createdClasses[3]._id,
    sectionName: 'A',
    sessionId: session._id,
    status: 'Active',
    parentDetails: {
      fatherName: 'Manoj Singh',
      motherName: 'Priya Singh',
      phone: '9811111104',
      email: 'manoj.singh@mail.com',
      occupation: 'Doctor',
    },
    emergencyContact: { name: 'Manoj Singh', relation: 'Father', phone: '9811111104' },
  });

  const st3 = await Student.create({
    admissionNo: 'ADM-2026-003',
    rollNo: '103',
    firstName: 'Kabir',
    lastName: 'Khan',
    gender: 'Male',
    dob: new Date('2019-02-10'),
    bloodGroup: 'B+',
    email: 'kabir.khan@student.edu',
    phone: '9811111105',
    address: 'Aliganj, Lucknow',
    classId: createdClasses[0]._id,
    sectionName: 'A',
    sessionId: session._id,
    status: 'Active',
    parentDetails: {
      fatherName: 'Imran Khan',
      motherName: 'Sana Khan',
      phone: '9811111106',
      email: 'parent@school.edu',
      occupation: 'Architect',
    },
  });

  const parentDoc = await Parent.create({
    name: 'Suresh Tiwari',
    email: 'parent@school.edu',
    phone: '9811111100',
    address: 'Gomti Nagar, Lucknow',
    occupation: 'Civil Engineer',
    childrenIds: [st1._id, st3._id],
    messages: [
      {
        senderRole: 'Teacher',
        senderName: 'Dr. Ananya Sharma',
        teacherName: 'Dr. Ananya Sharma',
        message: 'Aarav performed very well in the Mathematics unit quiz.',
      },
    ],
  });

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

  // 8. Users for All Roles
  const demoUsers = [
    { name: 'Super Admin', email: 'superadmin@school.edu', role: 'Super Admin' },
    { name: 'Principal Admin', email: 'admin@school.edu', role: 'Admin' },
    { name: 'Campus Manager', email: 'manager@school.edu', role: 'Manager' },
    { name: 'Dr. Ananya Sharma', email: 'teacher@school.edu', role: 'Teacher', linkedProfileId: t1._id, linkedModel: 'Teacher' },
    { name: 'Aarav Tiwari', email: 'student@school.edu', role: 'Student', linkedProfileId: st1._id, linkedModel: 'Student' },
    { name: 'Chief Accountant', email: 'accountant@school.edu', role: 'Accountant' },
    { name: 'Head Librarian', email: 'librarian@school.edu', role: 'Librarian' },
    { name: 'Front Desk Receptionist', email: 'receptionist@school.edu', role: 'Receptionist' },
    { name: 'Ramesh Kumar', email: 'peon@school.edu', role: 'Peon', linkedProfileId: staff1._id, linkedModel: 'Staff' },
    { name: 'Bahadur Singh', email: 'chowkidar@school.edu', role: 'Chowkidar', linkedProfileId: staff2._id, linkedModel: 'Staff' },
    { name: 'Suresh Tiwari', email: 'parent@school.edu', role: 'Parent', linkedProfileId: parentDoc._id, linkedModel: 'Parent' },
  ];
  for (const u of demoUsers) {
    await User.create({
      ...u,
      password: 'password123',
      status: 'Active',
    });
  }

  // 9. Attendance (Today & recent days)
  const today = new Date().toISOString().split('T')[0];
  await Attendance.insertMany([
    { date: today, targetType: 'Student', targetId: st1._id, targetName: `${st1.firstName} ${st1.lastName}`, classId: createdClasses[3]._id, sectionName: 'A', status: 'Present', source: 'Biometric' },
    { date: today, targetType: 'Student', targetId: st2._id, targetName: `${st2.firstName} ${st2.lastName}`, classId: createdClasses[3]._id, sectionName: 'A', status: 'Present', source: 'Manual' },
    { date: today, targetType: 'Student', targetId: st3._id, targetName: `${st3.firstName} ${st3.lastName}`, classId: createdClasses[0]._id, sectionName: 'A', status: 'Absent', remarks: 'Fever', source: 'Manual' },
    { date: today, targetType: 'Teacher', targetId: t1._id, targetName: t1.name, status: 'Present', source: 'Biometric' },
    { date: today, targetType: 'Staff', targetId: staff1._id, targetName: staff1.name, status: 'Present', source: 'Manual' },
  ]);

  // 10. Timetable
  await Timetable.create({
    classId: createdClasses[3]._id,
    sectionName: 'A',
    day: 'Monday',
    sessionId: session._id,
    periods: [
      { periodNo: 1, startTime: '08:00', endTime: '08:45', type: 'Class', subjectId: subMath._id, teacherId: t1._id, room: 'R-107' },
      { periodNo: 2, startTime: '08:45', endTime: '09:30', type: 'Class', subjectId: subSci._id, teacherId: t2._id, room: 'R-107' },
      { periodNo: 3, startTime: '09:30', endTime: '09:50', type: 'Break', label: 'Morning Break' },
      { periodNo: 4, startTime: '09:50', endTime: '10:35', type: 'Class', subjectId: subEng._id, teacherId: t3._id, room: 'R-107' },
      { periodNo: 5, startTime: '10:35', endTime: '11:15', type: 'Lunch', label: 'Lunch Time' },
      { periodNo: 6, startTime: '11:15', endTime: '12:00', type: 'Class', subjectId: subComp._id, teacherId: t2._id, room: 'Lab-1' },
    ],
  });

  // 11. Fees & Accounts
  await FeeStructure.create({
    title: 'Class 10 Monthly Tuition Fee',
    feeType: 'Monthly',
    classId: createdClasses[3]._id,
    sessionId: session._id,
    amount: 4500,
    lateFinePerDay: 25,
  });

  await FeeRecord.create({
    studentId: st1._id,
    classId: createdClasses[3]._id,
    sessionId: session._id,
    title: 'Tuition Fee - April 2026',
    feeType: 'Monthly',
    month: '2026-04',
    amount: 4500,
    discount: 0,
    lateFine: 0,
    netAmount: 4500,
    paidAmount: 4500,
    pendingAmount: 0,
    dueDate: new Date('2026-04-10'),
    status: 'Paid',
    payments: [{ receiptNo: 'RCP-1001', amount: 4500, method: 'Online Gateway', collectedBy: 'Admin' }],
  });

  await FeeRecord.create({
    studentId: st2._id,
    classId: createdClasses[3]._id,
    sessionId: session._id,
    title: 'Tuition Fee - April 2026',
    feeType: 'Monthly',
    month: '2026-04',
    amount: 4500,
    discount: 500,
    lateFine: 0,
    netAmount: 4000,
    paidAmount: 2000,
    pendingAmount: 2000,
    dueDate: new Date('2026-04-10'),
    status: 'Partial',
    payments: [{ receiptNo: 'RCP-1002', amount: 2000, method: 'UPI', collectedBy: 'Accountant' }],
  });

  await AccountTransaction.insertMany([
    { type: 'Income', category: 'Fee Income', title: 'April Tuition Collection', amount: 6500, referenceNo: 'RCP-1001', recordedBy: 'Accountant' },
    { type: 'Expense', category: 'Electricity Bills', title: 'Main Campus Electricity Bill', amount: 18500, referenceNo: 'BILL-902', recordedBy: 'Accountant' },
    { type: 'Expense', category: 'Stationery Expenses', title: 'Exam Answer Sheets & Chalks', amount: 4200, referenceNo: 'STN-301', recordedBy: 'Admin' },
  ]);

  // 12. Exams & Marks
  const exam = await Exam.create({
    name: 'Unit Test - I (2026)',
    examType: 'Unit Test',
    sessionId: session._id,
    classIds: [createdClasses[3]._id],
    startDate: new Date(Date.now() + 7 * 86400000),
    endDate: new Date(Date.now() + 14 * 86400000),
    published: true,
    schedule: [
      { classId: createdClasses[3]._id, subjectId: subMath._id, date: new Date(Date.now() + 7 * 86400000), startTime: '09:00', endTime: '11:00', room: 'Hall A', maxMarks: 100, passingMarks: 33 },
    ],
  });

  await ExamMark.insertMany([
    { examId: exam._id, studentId: st1._id, classId: createdClasses[3]._id, sectionName: 'A', subjectId: subMath._id, marksObtained: 92, maxMarks: 100, passingMarks: 33 },
    { examId: exam._id, studentId: st1._id, classId: createdClasses[3]._id, sectionName: 'A', subjectId: subEng._id, marksObtained: 86, maxMarks: 100, passingMarks: 33 },
    { examId: exam._id, studentId: st2._id, classId: createdClasses[3]._id, sectionName: 'A', subjectId: subMath._id, marksObtained: 88, maxMarks: 100, passingMarks: 33 },
  ]);

  // 13. Library
  const b1 = await Book.create({
    title: 'Concepts of Physics Vol. 1',
    author: 'H.C. Verma',
    isbn: '978-8177091878',
    bookCode: 'LIB-1001',
    category: 'Science',
    totalCopies: 15,
    availableCopies: 14,
    shelfLocation: 'Rack B-2',
    price: 450,
  });
  await BookIssue.create({
    bookId: b1._id,
    borrowerType: 'Student',
    borrowerId: st1._id,
    borrowerName: 'Aarav Tiwari',
    dueDate: new Date(Date.now() + 10 * 86400000),
    status: 'Issued',
  });

  // 14. Transport
  const veh = await Vehicle.create({
    vehicleNumber: 'UP-32-AB-4501',
    type: 'AC School Bus',
    capacity: 42,
    driverId: staff3._id,
    driverName: staff3.name,
    driverPhone: staff3.phone,
    status: 'Active',
  });
  await TransportRoute.create({
    routeName: 'Gomti Nagar Express',
    vehicleId: veh._id,
    stops: [
      { stopName: 'Patrakar Puram', pickupTime: '07:10 AM', dropTime: '02:20 PM', monthlyFee: 1200 },
      { stopName: 'Husariya Chauraha', pickupTime: '07:25 AM', dropTime: '02:05 PM', monthlyFee: 1000 },
    ],
    assignedStudents: [{ studentId: st1._id, stopName: 'Patrakar Puram' }],
  });

  // 15. Homework, Complaints, Admissions, Notices, Inventory, Events
  await Homework.create({
    title: 'Quadratic Equations Practice Set',
    description: 'Solve Exercise 4.2 questions 1 to 10 in your notebook.',
    classId: createdClasses[3]._id,
    sectionName: 'A',
    subjectId: subMath._id,
    teacherId: t1._id,
    dueDate: new Date(Date.now() + 3 * 86400000),
  });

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
    applyingClass: 'Class 2',
    previousSchool: 'Little Flower School',
    status: 'New',
  });

  await Notice.create({
    title: 'Admissions Open for Academic Session 2026-27',
    message: 'Registrations are now open from Pre-Primary to Class 12. Visit campus or apply online.',
    audience: 'All',
    category: 'Notice',
    publishedOnWebsite: true,
    createdBy: 'Principal Admin',
  });

  await InventoryItem.create({
    name: 'Classroom Dual Desks',
    category: 'Furniture',
    totalQty: 120,
    availableQty: 115,
    damagedQty: 5,
    unitPrice: 2800,
    location: 'Academic Block',
  });

  await SchoolEvent.create({
    title: 'Annual Science & Robotics Exhibition',
    category: 'Academic',
    startDate: new Date(Date.now() + 12 * 86400000),
    venue: 'Main Auditorium',
    description: 'Showcasing student innovation in AI, Robotics, and Sustainable Energy.',
    registrationRequired: true,
    showOnWebsite: true,
  });

  // 16. Settings & Dynamic Website CMS (0 hardcoded photos — Admin adds photos dynamically!)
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
      {
        title: 'Nurturing Global Citizens & Academic Excellence',
        subtitle: 'A holistic learning ecosystem blending moral values, modern STEM laboratories, and global vision.',
        ctaText: 'Apply for Admission',
        ctaLink: '#admissions',
        imageUrl: '',
        order: 1,
      },
      {
        title: 'Empowering Young Minds for Tomorrow',
        subtitle: 'From Montessori Pre-Primary to Senior Secondary & Cambridge pathways with caring educators.',
        ctaText: 'Explore Academics',
        ctaLink: '#academics',
        imageUrl: '',
        order: 2,
      },
    ],
    about: {
      title: 'Excellence in Education, Rooted in Values',
      mission: 'To inspire every child to become a compassionate, confident, and lifelong learner guided by global unity.',
      vision: 'Building a safer, smarter world where each student achieves intellectual, spiritual, and social excellence.',
      founderName: 'Founder & Visionary',
      founderMessage: 'Education is the most powerful foundation for world unity, character building, and scientific temper.',
      founderPhoto: '',
      principalName: 'Dr. Principal',
      principalMessage: 'We welcome students into a safe, dynamic, and joyful campus where curiosity thrives.',
      principalPhoto: '',
    },
    academicStages: [
      {
        title: 'Pre-Primary Years',
        ageGroup: 'Ages 3 – 5 (Montessori & KG)',
        description: 'Play-way discovery, sensory Montessori tools, phonics, music, and joyful foundational habits.',
        imageUrl: '',
      },
      {
        title: 'Primary Years',
        ageGroup: 'Classes I – V',
        description: 'Strong literacy, numeracy, environmental awareness, coding basics, and creative arts.',
        imageUrl: '',
      },
      {
        title: 'Junior Years',
        ageGroup: 'Classes VI – VIII',
        description: 'Conceptual depth in Sciences, Mathematics, Languages, Robotics, and collaborative projects.',
        imageUrl: '',
      },
      {
        title: 'Senior & Cambridge Wing',
        ageGroup: 'Classes IX – XII',
        description: 'Board exam mastery, olympiad mentoring, career counselling, and specialized Science/Commerce/Humanities labs.',
        imageUrl: '',
      },
    ],
    campuses: [
      {
        name: 'Main Knowledge Park Campus',
        address: '12 Knowledge Park, Station Road, Lucknow',
        phone: '+91 522 263 8606',
        email: 'maincampus@gmpseducation.org',
        imageUrl: '',
        description: 'Smart classrooms, Olympic-size sports complex, robotics lab, and 1,200-seat auditorium.',
      },
      {
        name: 'Gomti Nagar Extension Campus',
        address: 'Sector 4, Gomti Nagar Extension, Lucknow',
        phone: '+91 522 263 8610',
        email: 'gomtinagar@gmpseducation.org',
        imageUrl: '',
        description: 'Dedicated Cambridge wing, digital library, and green eco-friendly campus.',
      },
    ],
    gallery: [],
    testimonials: [
      {
        name: 'Suresh Tiwari',
        role: 'Parent of Class 10 Student',
        quote: 'The transparency of the ERP portal and the personal attention teachers give each child is unmatched.',
        photoUrl: '',
      },
      {
        name: 'Dr. Priya Singh',
        role: 'Parent & Alumna',
        quote: 'Balanced focus on academics, sports, and values makes this school truly special.',
        photoUrl: '',
      },
    ],
    careers: [
      {
        title: 'PGT Mathematics & Physics',
        department: 'Senior Secondary',
        type: 'Full-Time',
        description: 'M.Sc. with B.Ed. and minimum 3 years of CBSE/ICSE teaching experience.',
        isActive: true,
      },
      {
        title: 'Montessori Trained Educator',
        department: 'Pre-Primary',
        type: 'Full-Time',
        description: 'Passionate early-years educator fluent in activity-based learning.',
        isActive: true,
      },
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

  console.log('Seed completed successfully!');
  console.log('Demo Login -> email: superadmin@school.edu | password: password123');
  process.exit(0);
};

seed().catch((err) => {
  console.error('Seed error:', err);
  process.exit(1);
});
