// Starter directory. Verify each link and eligibility rule before launch, and extend with local (district / state) services.
module.exports = [
  // EDUCATION
  { category: 'education', title: 'SWAYAM Free Online Courses', description: 'Government MOOC platform with free courses from school level to postgraduate, with downloadable transcripts and video lectures.', provider: 'Ministry of Education', url: 'https://swayam.gov.in', tags: 'all' },
  { category: 'education', title: 'NVDA Screen Reader', description: 'Free, open-source screen reader for Windows that lets blind and low-vision students use computers, browsers and Office tools.', provider: 'NV Access', url: 'https://www.nvaccess.org', tags: 'visual', location: 'Global' },
  { category: 'education', title: 'Sugamya Pustakalaya (Accessible Library)', description: 'Online library of accessible books in multiple Indian languages for people with print disabilities.', provider: 'DAISY Forum of India', url: 'https://library.daisyindia.org', tags: 'visual,cognitive' },
  { category: 'education', title: 'NPTEL Video Lectures', description: 'Engineering, science and humanities courses by IITs and IISc with subtitles and free study material.', provider: 'IITs & IISc', url: 'https://nptel.ac.in', tags: 'hearing,all' },
  { category: 'education', title: 'Scholarships for Students with Disabilities', description: 'Central scheme portal listing pre-matric, post-matric, top-class and overseas scholarships for students with disabilities.', provider: 'Dept. of Empowerment of PwD', url: 'https://scholarships.gov.in', tags: 'all' },
  { category: 'education', title: 'Indian Sign Language Learning Resources', description: 'Learning videos, dictionary and teacher training material in Indian Sign Language (ISL).', provider: 'ISLRTC', url: 'https://islrtc.nic.in', tags: 'hearing,speech' },

  // EMPLOYMENT
  { category: 'employment', title: 'National Career Service - Divyang Job Portal', description: 'Search private and government jobs, register for career counselling and find employers who hire persons with disabilities.', provider: 'Ministry of Labour & Employment', url: 'https://www.ncs.gov.in', tags: 'all' },
  { category: 'employment', title: 'NHFDC Concessional Loans', description: 'Low-interest loans for self-employment, skill training and education for persons with disabilities.', provider: 'National Handicapped Finance & Development Corporation', url: 'https://www.nhfdc.nic.in', tags: 'all', cost: 'Loan' },
  { category: 'employment', title: 'Skill India Digital', description: 'Free skill courses and certification with a dedicated track for persons with disabilities.', provider: 'Skill India', url: 'https://www.skillindiadigital.gov.in', tags: 'all' },
  { category: 'employment', title: 'Remote Work & Freelance Starter Guide', description: 'Plain-language guide to freelancing, remote jobs and building a portfolio using accessible tools.', provider: 'Inclusive Access', url: '#', tags: 'mobility,cognitive,all' },
  { category: 'employment', title: 'Reservation in Government Jobs (RPwD Act)', description: 'Understand the 4% reservation in government posts and the benchmark disability categories.', provider: 'Dept. of Empowerment of PwD', url: 'https://disabilityaffairs.gov.in', tags: 'all' },

  // GOVERNMENT SERVICES
  { category: 'services', title: 'UDID Card (Unique Disability ID)', description: 'Apply for a single national ID and disability certificate accepted for benefits across India.', provider: 'Government of India', url: 'https://www.swavlambancard.gov.in', tags: 'all' },
  { category: 'services', title: 'Disability Pension Schemes', description: 'Find central and state pension schemes. Eligibility and amounts differ by state - check with your district social welfare office.', provider: 'State Social Welfare Departments', url: 'https://disabilityaffairs.gov.in', tags: 'all', cost: 'Varies' },
  { category: 'services', title: 'Concession on Railway Travel', description: 'Apply for travel concessions for persons with disabilities and one escort on Indian Railways.', provider: 'Indian Railways', url: 'https://indianrailways.gov.in', tags: 'all', cost: 'Concession' },
  { category: 'services', title: 'ADIP Scheme - Assistive Devices', description: 'Financial aid to purchase aids such as wheelchairs, hearing aids, braille kits and prosthetics.', provider: 'Dept. of Empowerment of PwD', url: 'https://disabilityaffairs.gov.in', tags: 'mobility,hearing,visual', cost: 'Subsidised' },
  { category: 'services', title: 'Accessible India Campaign (Sugamya Bharat)', description: 'Report inaccessible buildings, transport and websites and track accessibility improvements.', provider: 'Government of India', url: 'https://accessibleindia.gov.in', tags: 'all' },

  // ESSENTIAL INFORMATION
  { category: 'information', title: 'Your Rights under the RPwD Act, 2016', description: 'Plain-language summary of rights to education, employment, accessibility and protection from discrimination.', provider: 'Dept. of Empowerment of PwD', url: 'https://disabilityaffairs.gov.in', tags: 'all' },
  { category: 'information', title: 'Free Legal Aid', description: 'Free legal services for persons with disabilities and people from low-income backgrounds.', provider: 'NALSA', url: 'https://nalsa.gov.in', tags: 'all' },
  { category: 'information', title: 'Tele-MANAS Mental Health Helpline', description: 'Free, 24x7 tele-mental-health support in multiple languages. Call 14416 or 1-800-891-4416.', provider: 'Ministry of Health', url: 'https://telemanas.mohfw.gov.in', tags: 'cognitive,all', cost: 'Free' },
  { category: 'information', title: 'e-Sanjeevani Teleconsultation', description: 'Free online doctor consultations from home - useful if travelling to a clinic is difficult.', provider: 'Ministry of Health', url: 'https://esanjeevani.mohfw.gov.in', tags: 'mobility,all' },
  { category: 'information', title: 'Digital Accessibility Basics (WCAG)', description: 'Beginner guide to the web accessibility standards that make websites usable by everyone.', provider: 'W3C WAI', url: 'https://www.w3.org/WAI/fundamentals/accessibility-intro/', tags: 'all', location: 'Global' }
];
