const express = require('express');
const Settings = require('../models/Settings');
const SiteContent = require('../models/SiteContent');
const AcademicSession = require('../models/AcademicSession');
const Notice = require('../models/Notice');
const SchoolEvent = require('../models/SchoolEvent');
const ClassRoom = require('../models/ClassRoom');
const Student = require('../models/Student');
const Teacher = require('../models/Teacher');
const User = require('../models/User');
const Complaint = require('../models/Complaint');
const EmailOtp = require('../models/EmailOtp');
const AdmissionEnquiry = require('../models/AdmissionEnquiry');
const { sendMail, notifyAsync, getAdminNotificationEmail } = require('../utils/mailer');

const router = express.Router();

const computeUpcomingSession = (activeName = '2026-2027') => {
  const m = String(activeName).match(/^(\d{4})-(\d{4})$/);
  if (m) {
    const start = Number(m[1]) + 1;
    const end = Number(m[2]) + 1;
    return `${start}-${end}`;
  }
  const yr = new Date().getFullYear() + 1;
  return `${yr}-${yr + 1}`;
};

// Completely dynamic public data for the school website
router.get('/site-data', async (req, res) => {
  try {
    const [settings, siteContent, sessions, notices, events, classes, studentCount, teacherCount] =
      await Promise.all([
        Settings.findOne().lean(),
        SiteContent.findOne().lean(),
        AcademicSession.find().sort({ startDate: 1 }).lean(),
        Notice.find({ publishedOnWebsite: true }).sort({ createdAt: -1 }).limit(12).lean(),
        SchoolEvent.find({ showOnWebsite: true }).sort({ startDate: 1 }).limit(12).lean(),
        ClassRoom.find().select('name sections').sort({ numericOrder: 1 }).lean(),
        Student.countDocuments({ status: 'Active' }),
        Teacher.countDocuments({ status: 'Active' }),
      ]);

    const activeName = settings?.activeSessionName || sessions.find((s) => s.isActive)?.name || '2026-2027';
    const nextSessionDoc = sessions.find((s) => !s.isActive && s.name > activeName);
    const upcomingSession = nextSessionDoc?.name || computeUpcomingSession(activeName);

    res.json({
      settings: settings || {},
      siteContent: siteContent || {},
      upcomingSession,
      notices,
      events,
      classes,
      liveStats: {
        activeStudents: studentCount,
        teachers: teacherCount,
        classes: classes.length,
        campuses: (siteContent?.campuses || []).length || 1,
      },
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Public Email OTP Sender (Registration / Contact) with duplicate email guard for registration
router.post('/send-otp', async (req, res) => {
  try {
    const email = (req.body.email || '').toLowerCase().trim();
    const purpose = req.body.purpose === 'contact' ? 'contact' : 'registration';
    if (!email || !email.includes('@')) {
      return res.status(400).json({ message: 'Please enter a valid email address' });
    }

    if (purpose === 'registration') {
      const [existingUser, existingStudent, existingEnquiry] = await Promise.all([
        User.findOne({ email }).lean(),
        Student.findOne({ email }).lean(),
        AdmissionEnquiry.findOne({ email, status: { $ne: 'Rejected' } }).lean(),
      ]);
      if (existingUser || existingStudent || existingEnquiry) {
        return res.status(400).json({
          message:
            'This email is already registered or has an active admission request. Duplicate emails are not allowed.',
        });
      }
    }

    const otp = String(Math.floor(100000 + Math.random() * 900000));
    await EmailOtp.findOneAndUpdate(
      { email, purpose },
      {
        email,
        purpose,
        otp,
        verified: false,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000),
      },
      { upsert: true, returnDocument: 'after' }
    );

    let mailResult = { sent: false };
    try {
      mailResult = await sendMail({
        to: email,
        subject:
          purpose === 'registration'
            ? 'Student Registration Email OTP'
            : 'Contact Verification OTP',
        title: 'Email Verification OTP',
        bodyHtml: `<p>Use the following 6-digit OTP to verify your email address for <strong>${
          purpose === 'registration' ? 'Upcoming Session Student Registration' : 'Contact Form'
        }</strong>:</p><div style="font-size:28px;font-weight:bold;letter-spacing:6px;background:#f1f5f9;padding:14px 20px;text-align:center;border-radius:8px;color:#0B3B78;margin:16px 0;">${otp}</div><p style="font-size:12px;color:#64748b;">Valid for 10 minutes.</p>`,
      });
    } catch (err) {
      console.error('Public OTP send error:', err.message);
      mailResult = { sent: false, reason: err.message };
    }

    if (!mailResult.sent) {
      console.log(`[Public OTP Fallback] ${email} (${purpose}) -> OTP: ${otp} | Reason: ${mailResult.reason || 'Unknown'}`);
    }

    res.json({
      message: mailResult.sent
        ? `6-digit verification OTP sent to ${email}. Please check your inbox (and spam folder).`
        : `OTP generated for ${email} (${mailResult.reason || 'Email delivery unavailable'} — preview OTP shown below).`,
      emailSent: mailResult.sent,
      mailError: mailResult.sent ? undefined : mailResult.reason,
      previewOtp: mailResult.sent ? undefined : otp,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Verify Public Email OTP
router.post('/verify-otp', async (req, res) => {
  try {
    const email = (req.body.email || '').toLowerCase().trim();
    const otp = String(req.body.otp || '').trim();
    const purpose = req.body.purpose === 'contact' ? 'contact' : 'registration';

    if (!email || !otp) {
      return res.status(400).json({ message: 'Email and 6-digit OTP are required' });
    }

    const doc = await EmailOtp.findOne({ email, purpose });
    if (!doc || doc.otp !== otp) {
      return res.status(400).json({ message: 'Invalid OTP code' });
    }
    if (!doc.expiresAt || doc.expiresAt < new Date()) {
      return res.status(400).json({ message: 'OTP expired. Please request a new OTP.' });
    }
    doc.verified = true;
    await doc.save();
    res.json({ verified: true, message: 'Email verified successfully!' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
});

// Public Student Registration (Upcoming Session ONLY + Verified Email + No Duplicates)
router.post('/admission-enquiry', async (req, res) => {
  try {
    const {
      studentName,
      parentName,
      phone,
      email,
      applyingClass,
      dob,
      previousSchool,
      address,
      notes,
      sessionName,
    } = req.body;

    const cleanEmail = (email || '').toLowerCase().trim();
    if (!studentName || !parentName || !phone || !cleanEmail || !applyingClass) {
      return res.status(400).json({
        message: 'Student name, parent name, phone, verified email and applying class are required',
      });
    }

    // Require OTP email verification
    const otpDoc = await EmailOtp.findOne({
      email: cleanEmail,
      purpose: 'registration',
      verified: true,
    });
    if (!otpDoc) {
      return res.status(400).json({
        message: 'Please verify your email address with OTP before submitting registration',
      });
    }

    // Enforce no duplicate email
    const [existingUser, existingStudent, existingEnquiry] = await Promise.all([
      User.findOne({ email: cleanEmail }).lean(),
      Student.findOne({ email: cleanEmail }).lean(),
      AdmissionEnquiry.findOne({ email: cleanEmail, status: { $ne: 'Rejected' } }).lean(),
    ]);
    if (existingUser || existingStudent || existingEnquiry) {
      return res.status(400).json({
        message: 'This email is already registered or has an active registration request',
      });
    }

    const settings = await Settings.findOne().lean();
    const upcomingSession = sessionName || computeUpcomingSession(settings?.activeSessionName || '2026-2027');

    const created = await AdmissionEnquiry.create({
      type: 'Application',
      studentName,
      parentName,
      phone,
      email: cleanEmail,
      emailVerified: true,
      sessionName: upcomingSession,
      applyingClass,
      dob: dob || undefined,
      previousSchool: previousSchool || '',
      address: address || '',
      notes: notes || '',
      status: 'New',
    });

    await EmailOtp.deleteMany({ email: cleanEmail, purpose: 'registration' });

    const adminEmail = await getAdminNotificationEmail();
    let applicantMailResult = { sent: false };
    try {
      applicantMailResult = await sendMail({
        to: cleanEmail,
        subject: `Registration Request Successfully Submitted — ${studentName} (${upcomingSession})`,
        title: 'Registration Request Successfully Submitted',
        bodyHtml: `<p>Dear <strong>${parentName}</strong>,</p><p>Your registration request for <strong>${studentName}</strong> (Class: <strong>${applyingClass}</strong>, Session: <strong>${upcomingSession}</strong>) has been <strong>successfully submitted</strong>.</p><p>Your application is now pending review and approval by the <strong>Super Admin</strong>. Once accepted, you will receive another email containing your ERP Portal <strong>login email and auto-generated password</strong> so you can sign in.</p>`,
      });
    } catch (mailErr) {
      console.error('Registration confirmation email error:', mailErr.message);
      applicantMailResult = { sent: false, reason: mailErr.message };
    }

    if (adminEmail) {
      notifyAsync({
        to: adminEmail,
        subject: `New Student Registration: ${studentName} (${applyingClass})`,
        title: 'New Upcoming Session Registration',
        bodyHtml: `<p><strong>Student:</strong> ${studentName}<br/><strong>Parent:</strong> ${parentName}<br/><strong>Class:</strong> ${applyingClass}<br/><strong>Session:</strong> ${upcomingSession}<br/><strong>Phone:</strong> ${phone}<br/><strong>Email:</strong> ${cleanEmail} (Verified)</p><p><em>Awaiting Super Admin approval in Admissions module.</em></p>`,
      });
    }

    res.status(201).json({
      message: applicantMailResult.sent
        ? `Registration request successfully submitted for Session ${upcomingSession}! Confirmation email sent to ${cleanEmail}.`
        : `Registration request successfully submitted for Session ${upcomingSession}! (Note: Email server not configured — Super Admin can review & approve in Admissions.)`,
      emailSent: applicantMailResult.sent,
      enquiry: created,
    });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

// Public Contact Form (Verified Email + Email to Sender & Admin)
router.post('/contact', async (req, res) => {
  try {
    const { name, email, phone, subject, message } = req.body;
    const cleanEmail = (email || '').toLowerCase().trim();
    if (!name || !cleanEmail || !subject || !message) {
      return res.status(400).json({ message: 'Name, verified email, subject and message are required' });
    }

    const otpDoc = await EmailOtp.findOne({ email: cleanEmail, purpose: 'contact', verified: true });
    if (!otpDoc) {
      return res.status(400).json({ message: 'Please verify your email via OTP before sending message' });
    }

    await Complaint.create({
      complainantName: name,
      complainantRole: 'Public',
      targetType: 'General',
      subject: `[Contact] ${subject}`,
      description: `${message}\n\nContact Email: ${cleanEmail} | Phone: ${phone || 'N/A'}`,
      status: 'Pending',
      history: [{ action: 'Submitted', by: name, note: 'Submitted from Public Contact Page' }],
    });

    await EmailOtp.deleteMany({ email: cleanEmail, purpose: 'contact' });

    const adminEmail = await getAdminNotificationEmail();
    notifyAsync({
      to: cleanEmail,
      subject: `Thank you for contacting us — ${subject}`,
      title: 'Message Received',
      bodyHtml: `<p>Hello <strong>${name}</strong>,</p><p>Thank you for reaching out regarding <strong>${subject}</strong>. Our school desk will get back to you soon.</p>`,
    });
    if (adminEmail) {
      notifyAsync({
        to: adminEmail,
        subject: `Website Contact Message: ${subject}`,
        title: 'New Website Contact Message',
        bodyHtml: `<p><strong>From:</strong> ${name} (${cleanEmail} • ${phone || 'N/A'})</p><p><strong>Subject:</strong> ${subject}</p><p>${message}</p>`,
      });
    }

    res.status(201).json({ message: 'Your message has been sent successfully! Confirmation mailed to you.' });
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
});

module.exports = router;
