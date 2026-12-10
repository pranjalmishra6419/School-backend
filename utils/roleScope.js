const Student = require('../models/Student');
const Parent = require('../models/Parent');
const Teacher = require('../models/Teacher');
const Staff = require('../models/Staff');

const isManagementRole = (role) => ['Super Admin', 'Admin', 'Manager'].includes(role);

const getStudentForUser = async (user) => {
  if (!user) return null;
  if (user.linkedModel === 'Student' && user.linkedProfileId) {
    return Student.findById(user.linkedProfileId).lean();
  }
  if (user.email) {
    return Student.findOne({ email: user.email.toLowerCase().trim() }).lean();
  }
  return null;
};

const getParentForUser = async (user) => {
  if (!user) return null;
  if (user.linkedModel === 'Parent' && user.linkedProfileId) {
    return Parent.findById(user.linkedProfileId).lean();
  }
  if (user.email) {
    return Parent.findOne({ email: user.email.toLowerCase().trim() }).lean();
  }
  return null;
};

const getTeacherForUser = async (user) => {
  if (!user) return null;
  if (user.linkedModel === 'Teacher' && user.linkedProfileId) {
    return Teacher.findById(user.linkedProfileId).lean();
  }
  if (user.email) {
    return Teacher.findOne({ email: user.email.toLowerCase().trim() }).lean();
  }
  return null;
};

const getStaffForUser = async (user) => {
  if (!user) return null;
  if (user.linkedModel === 'Staff' && user.linkedProfileId) {
    return Staff.findById(user.linkedProfileId).lean();
  }
  if (user.name) {
    return Staff.findOne({ name: user.name.trim() }).lean();
  }
  return null;
};

module.exports = {
  isManagementRole,
  getStudentForUser,
  getParentForUser,
  getTeacherForUser,
  getStaffForUser,
};
