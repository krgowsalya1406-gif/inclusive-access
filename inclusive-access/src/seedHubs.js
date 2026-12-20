// Starting entries for the Education and Employment hubs. Every entry is an official or established public source, and the
// text only repeats what that source's own page says. What a page did not say is stated as "not stated". Administrators can add more.
const VERIFIED = '2026-12-20';

const learning = [
  {
    slug: 'swayam', category: 'courses', title: 'SWAYAM online courses',
    description: 'A national platform of online courses, shown on its site as an initiative of the Ministry of Education (Government of India). The site does not describe accessibility features, so check each course for captions or a transcript before you enrol.',
    simple_text: 'Online courses from the Government of India. Before you join a course, check if it has captions or a transcript.',
    url: 'https://swayam.gov.in/', source_name: 'SWAYAM, Ministry of Education (Government of India)'
  },
  {
    slug: 'nptel', category: 'courses', title: 'NPTEL courses from the IITs and IISc',
    description: 'Courses from the IITs and IISc that anyone can learn from for free. An optional proctored exam gives a certificate. The site says it is funded by the Ministry of Education. Accessibility features are not stated on the home page.',
    simple_text: 'Free courses from the IITs and IISc. You only pay if you choose the optional exam for a certificate. (Exam fee: not stated here, check the site.)',
    url: 'https://nptel.ac.in/', source_name: 'NPTEL (IITs and IISc)'
  },
  {
    slug: 'nsp', category: 'scholarships', title: 'National Scholarship Portal',
    description: 'A government platform for scholarship applications. The portal states that students with disabilities must first log in to the UDID portal and agree to share their UDID details. Without that step they cannot submit an application. Which scholarships you qualify for: not stated here, check the portal.',
    simple_text: 'Apply for scholarships here. If you have a disability, first log in to the UDID portal and agree to share your UDID details. You cannot apply without this step.',
    url: 'https://scholarships.gov.in/', source_name: 'National Scholarship Portal (scholarships.gov.in)'
  },
  {
    slug: 'sugamya', category: 'accessible-books', title: 'Sugamya Pustakalaya accessible library',
    description: 'An online library of books in accessible formats such as DAISY audio, EPUB, Braille-ready files and plain text, for people with visual and other print disabilities. It is a joint effort of the DAISY Forum of India and others. Access is through membership, usually via a DAISY Forum of India member organisation. Fees for membership: ask the organisation.',
    simple_text: 'A big library of books for people who cannot read normal print. You can get audio, large text and Braille-ready files. You join through a DAISY Forum of India member organisation.',
    url: 'https://library.daisyindia.org/welcomeLink.action', source_name: 'DAISY Forum of India; see also depwd.gov.in/en/sugamya-pustakalaya/'
  }
];

const portals = [
  {
    name: 'National Career Service (NCS)', url: 'https://www.ncs.gov.in/',
    note: 'A government job and career portal, shown as an initiative of the Ministry of Labour and Employment. It has a "Jobs for Differently Abled" link under Search for Jobs. Listings change daily, so they are not copied here.',
    verified_on: VERIFIED
  }
];

module.exports = { learning, portals, VERIFIED };
