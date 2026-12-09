const mongoose = require('mongoose');

const siteContentSchema = new mongoose.Schema(
  {
    heroSlides: [
      {
        title: String,
        subtitle: String,
        ctaText: String,
        ctaLink: String,
        imageUrl: String,
        order: { type: Number, default: 0 },
      },
    ],
    about: {
      title: { type: String, default: 'Shaping Global Citizens Since 1959' },
      mission: { type: String, default: '' },
      vision: { type: String, default: '' },
      founderName: { type: String, default: '' },
      founderMessage: { type: String, default: '' },
      founderPhoto: { type: String, default: '' },
      principalName: { type: String, default: '' },
      principalMessage: { type: String, default: '' },
      principalPhoto: { type: String, default: '' },
    },
    academicStages: [
      {
        title: String,
        ageGroup: String,
        description: String,
        imageUrl: String,
      },
    ],
    campuses: [
      {
        name: String,
        address: String,
        phone: String,
        email: String,
        imageUrl: String,
        description: String,
      },
    ],
    gallery: [
      {
        title: String,
        category: String,
        imageUrl: String,
        uploadedAt: { type: Date, default: Date.now },
      },
    ],
    testimonials: [
      {
        name: String,
        role: String,
        quote: String,
        photoUrl: String,
      },
    ],
    careers: [
      {
        title: String,
        department: String,
        type: { type: String, default: 'Full-Time' },
        description: String,
        isActive: { type: Boolean, default: true },
      },
    ],
    highlights: [
      {
        label: String,
        value: String,
      },
    ],
    socialLinks: {
      facebook: { type: String, default: '' },
      instagram: { type: String, default: '' },
      youtube: { type: String, default: '' },
      twitter: { type: String, default: '' },
    },
    uiConfig: {
      primaryColor: { type: String, default: '#0B3B78' },
      accentColor: { type: String, default: '#F58B16' },
      topBannerText: { type: String, default: 'Admissions Open for Upcoming Session — Apply Online with Verified Email' },
      heroBadgeText: { type: String, default: 'Holistic Global Education' },
      contactHeadline: { type: String, default: 'Get in Touch With Our Campus Desk' },
      contactSubtext: { type: String, default: 'Have questions about admissions, academics, or campus visits? Reach out anytime.' },
      officeHours: { type: String, default: 'Mon – Sat: 8:00 AM – 3:30 PM' },
      footerAbout: { type: String, default: 'Empowering young minds with academic excellence, character values, and global citizenship.' },
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('SiteContent', siteContentSchema);
