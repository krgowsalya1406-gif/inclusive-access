// Government schemes for persons with disabilities. Every entry says only what an official page stated when it was checked
// (verified_on). Anything the page did not state is written as "not stated" so nobody is told an amount or rule that was guessed.
// Lists are stored as arrays and shown as bullet points / a document checklist.
const V = '2026-12-19';
module.exports = [
  {
    slug: 'udid', title: 'Unique Disability ID (UDID / Swavlamban card)', level: 'national', state: 'All India', category: 'identity',
    summary: 'A national identity card for persons with disabilities. Disability certificates and UDID cards are issued through the official UDID portal by the medical authorities each state has notified.',
    eligibility: ['For persons with a disability recognised under the Rights of Persons with Disabilities Act, 2016.', 'Exact conditions are set by the portal and your state. Check them on the official site before you apply.'],
    how_to_apply: ['Register and apply on the official UDID portal (swavlambancard.gov.in).', 'Upload your documents and finish the form.', 'You are then assessed by the medical authority your state has notified.', 'Track your application on the same portal.'],
    documents: ['Aadhaar card', 'Recent passport-size photo', 'Signature or thumb impression', 'Existing disability certificate, if you have one', 'Please confirm the full list on the official portal; it can change.'],
    source_name: 'Department of Empowerment of Persons with Disabilities and India.gov.in', source_url: 'https://depwd.gov.in/unique-disability-id-udid/', apply_url: 'https://www.swavlambancard.gov.in/', verified_on: V,
    notes: 'The document list above is the commonly asked set; the official portal was not readable in full when checked.'
  },
  {
    slug: 'adip', title: 'ADIP: aids and assistive devices', level: 'national', state: 'All India', category: 'assistive',
    summary: 'Government help to buy or fit aids and assistive devices (for example artificial limbs and other certified devices) so that persons with disabilities can function more independently.',
    eligibility: ['An Indian citizen of any age.', 'A disability certificate of 40% or more.', 'You have not received the same aid or device from any source in the last three years (one year for children under 12).', 'There is a family income limit. The current figure is on the official FAQ page; confirm it there.'],
    how_to_apply: ['Apply online on the ADIP portal, using the beneficiary registration tab.', 'Or send a request letter with the documents to the address given on the official FAQ page.'],
    documents: ['Disability certificate (40% or more)', 'Address proof: Aadhaar, Voter ID or ration card', 'Income certificate', 'A written undertaking that you have not received the same aid from any source in the last three years', 'The official FAQ lists more items: please check it.'],
    source_name: 'Department of Empowerment of Persons with Disabilities (ADIP portal)', source_url: 'https://adip.depwd.gov.in/faq_adip', apply_url: 'https://adip.depwd.gov.in/', verified_on: V,
    notes: ''
  },
  {
    slug: 'igndps', title: 'Indira Gandhi National Disability Pension Scheme', level: 'national', state: 'All India', category: 'pension',
    summary: 'A monthly pension for persons with severe or multiple disabilities from families below the poverty line, under the National Social Assistance Programme of the Ministry of Rural Development.',
    eligibility: ['Age 18 to 79 years.', 'Disability of 80% or more (severe or multiple disability).', 'Belongs to a Below Poverty Line (BPL) family.', 'The central amount is Rs 300 a month for ages 18 to 79 and Rs 500 from age 80. States can add to this, so your state may pay more.'],
    how_to_apply: ['Applications are handled by your state government (social welfare department).', 'Look up your state on myScheme, the government portal, or ask your local social welfare office.'],
    documents: ['BPL card or other proof of being below the poverty line', 'Disability certificate showing 80% or more', 'Age proof', 'Your state may ask for more: confirm with the local office.'],
    source_name: 'myScheme (Government of India) and Lok Sabha / Rajya Sabha replies', source_url: 'https://myscheme.gov.in/schemes/igndps', apply_url: 'https://myscheme.gov.in/schemes/igndps', verified_on: V,
    notes: 'The amount paid in Tamil Nadu was not confirmed here. Ask the district office.'
  },
  {
    slug: 'tn-maintenance-severe', title: 'Tamil Nadu: maintenance allowance for severely affected persons', level: 'state', state: 'Tamil Nadu', category: 'allowance',
    summary: 'A monthly maintenance allowance run by the Tamil Nadu Department for the Welfare of Differently Abled Persons for people whose disabilities cannot be meaningfully rehabilitated through other initiatives. It is paid straight to the person\'s bank account from the treasury.',
    eligibility: ['The myScheme page states a disability rating above 75%.', 'The monthly amount, any age or income conditions and the application steps were not stated on that page. Ask the District Differently Abled Welfare Office for the current rules.'],
    how_to_apply: ['Contact the District Differently Abled Welfare Office in your district for the application form and the current conditions.'],
    documents: ['Not stated on the source checked. Ask the district office for the current list.'],
    source_name: 'myScheme and Tamil Nadu Department for the Welfare of Differently Abled Persons', source_url: 'https://www.myscheme.gov.in/schemes/matsap', apply_url: '', verified_on: V,
    notes: 'Tamil Nadu also has separate allowances for intellectually disabled persons and for persons with muscular dystrophy; see the myScheme site.'
  },
  {
    slug: 'tn-personal-assistance', title: 'Tamil Nadu: personal assistance allowance for high support need', level: 'state', state: 'Tamil Nadu', category: 'allowance',
    summary: 'An allowance from the Tamil Nadu Department for the Welfare of Differently Abled Persons for differently abled persons who need help with activities of daily living.',
    eligibility: ['For differently abled persons who need assistance with activities of daily living.', 'No other conditions were listed on the page checked.'],
    how_to_apply: ['Apply offline on the prescribed form, which is available at the District Differently Abled Welfare Office.'],
    documents: ['Not listed on the source checked. Ask the district office for the current list.'],
    source_name: 'myScheme and Tamil Nadu Department for the Welfare of Differently Abled Persons', source_url: 'https://myscheme.gov.in/schemes/sopaatdapwhsn', apply_url: '', verified_on: V,
    notes: 'The page states Rs 1,000 but does not say how often it is paid. Confirm with the district office.'
  }
];
