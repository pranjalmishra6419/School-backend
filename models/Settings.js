
const mongoose = require('mongoose');

const settingsSchema = new mongoose.Schema(
  {
    // School Information
    schoolName: {
      type: String,
      default: 'Global Montessori & Public School'
    },

    schoolMotto: {
      type: String,
      default: 'Jai Jagat • Excellence in Holistic Education'
    },

    schoolLogo: {
      type: String,
      default: ''
    },

    address: {
      type: String,
      default: '12 Knowledge Park, Station Road, Lucknow, India'
    },

    phone: {
      type: String,
      default: '+91 522 263 8606'
    },

    email: {
      type: String,
      default: 'info@gmpseducation.org'
    },

    website: {
      type: String,
      default: 'https://gmpseducation.org'
    },

    // Academic Session
    activeSessionName: {
      type: String,
      default: '2026-2027'
    },

    // Attendance Settings
    attendanceSettings: {
      lateAfterTime: {
        type: String,
        default: '08:15'
      },

      biometricEnabled: {
        type: Boolean,
        default: true
      }
    },

    // Fee Settings
    feeSettings: {
      currencySymbol: {
        type: String,
        default: '₹'
      },

      defaultLateFinePerDay: {
        type: Number,
        default: 20
      },

      onlineGatewayEnabled: {
        type: Boolean,
        default: true
      }
    },

    // Examination Settings
    examSettings: {
      gradingScale: {
        type: [
          {
            grade: {
              type: String,
              required: true
            },

            minPercent: {
              type: Number,
              required: true
            },

            maxPercent: {
              type: Number,
              required: true
            },

            remark: {
              type: String,
              required: true
            }
          }
        ],

        default: [
          {
            grade: 'A+',
            minPercent: 90,
            maxPercent: 100,
            remark: 'Outstanding'
          },
          {
            grade: 'A',
            minPercent: 80,
            maxPercent: 89.99,
            remark: 'Excellent'
          },
          {
            grade: 'B+',
            minPercent: 70,
            maxPercent: 79.99,
            remark: 'Very Good'
          },
          {
            grade: 'B',
            minPercent: 60,
            maxPercent: 69.99,
            remark: 'Good'
          },
          {
            grade: 'C',
            minPercent: 50,
            maxPercent: 59.99,
            remark: 'Satisfactory'
          },
          {
            grade: 'D',
            minPercent: 33,
            maxPercent: 49.99,
            remark: 'Pass'
          },
          {
            grade: 'F',
            minPercent: 0,
            maxPercent: 32.99,
            remark: 'Needs Improvement'
          }
        ]
      }
    },

    // Notification Settings
    notificationSettings: {
      smsEnabled: {
        type: Boolean,
        default: false
      },

      emailEnabled: {
        type: Boolean,
        default: true
      },

      inAppEnabled: {
        type: Boolean,
        default: true
      }
    },

    // Optional removable Super Admin Credentials Directory visibility
    showCredentialsDirectory: {
      type: Boolean,
      default: true
    }
  },

  {
    timestamps: true
  }
);

const Settings = mongoose.model('Settings', settingsSchema);

module.exports = Settings;
