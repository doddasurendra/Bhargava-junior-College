/**
 * The student record, field by field (STUDENT RECORDS prompt §1). One catalogue drives the Add/Edit forms,
 * Student 360°, the Excel import mapping, the template, exports, data checks and change history.
 * Stored in students.profile[section][field]; a few fields are mirrored to students columns (see BASE_COLUMNS).
 */
export type FieldType = 'text' | 'textarea' | 'phone' | 'email' | 'date' | 'number' | 'money' | 'percent' | 'select' | 'pin' | 'year' | 'time';
export interface FieldDef {
  key: string;
  label: string;
  te: string;
  hi: string;
  type: FieldType;
  options?: readonly string[];
  required?: boolean;
  /** calculated by the server; never typed by hand */
  auto?: boolean;
  /** never typed in a text field (Aadhaar) */
  note?: string;
}
export interface SectionDef { key: string; label: string; te: string; hi: string; tab: TabKey; fields: FieldDef[] }

export const GENDERS = ['Male', 'Female', 'Other'] as const;
export const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'] as const;
export const CAMPUSES = ['Bairamalguda', 'Kuntloor', 'LB Nagar', 'Karmanghat'] as const;
export const CLASSES = ['XI', 'XII'] as const;
export const STREAMS = ['MPC + IIT-JEE', 'BiPC - NEET'] as const;
export const STREAM_SHORT = ['MPC', 'BiPC'] as const;
export const TRACKS = ['JEE Main', 'JEE Advanced', 'NEET'] as const;
export const SECTIONS = ['A', 'B', 'C', 'D', 'E'] as const;
export const ADMISSION_MODES = ['Day Scholar', 'AC Residential', 'Semi-AC Residential'] as const;
export const ADMISSION_STATUSES = ['Enquiry', 'Applied', 'Confirmed – College ID issued', 'Cancelled'] as const;
export const STUDENT_STATUSES = ['Active', 'On Leave', 'Discontinued', 'Alumni'] as const;
export const HOSTEL_ALLOCATION = ['Allocated', 'Waitlisted', 'Vacated', 'N/A – Day Scholar'] as const;
export const DOC_STATUSES = ['Verified', 'Submitted – pending verification', 'Pending', 'Not applicable'] as const;
export const ATTENDANCE_STATUSES = ['Present', 'Absent', 'Late', 'Half Day'] as const;
export const PAYMENT_MODES = ['UPI', 'Bank Transfer (NEFT)', 'Cash', 'Debit/Credit Card', 'Cheque'] as const;
export const FEE_COMPONENTS = ['Course Fee', 'Application Fee', 'Registration Fee', 'Miscellaneous Fee', 'Hostel Fee', 'Transport Fee', 'Other Fee'] as const;
export const TERMS = ['Term 1', 'Term 2', 'Term 3', 'One-time'] as const;
export const YES_NO = ['Yes', 'No'] as const;
export const BOARDS = ['SSC', 'CBSE', 'ICSE', 'Other'] as const;

const f = (key: string, label: string, te: string, hi: string, type: FieldType = 'text', o: Partial<FieldDef> = {}): FieldDef => ({ key, label, te, hi, type, ...o });

export type TabKey = 'overview' | 'personal' | 'address' | 'school' | 'admission' | 'class' | 'hostel' | 'fees' | 'documents' | 'attendance' | 'ipe' | 'competitive' | 'entrance' | 'medical' | 'history' | 'notes';

export const SECTION_DEFS: SectionDef[] = [
  { key: 'student', label: 'Student details', te: 'విద్యార్థి వివరాలు', hi: 'छात्र विवरण', tab: 'personal', fields: [
    f('collegeId', 'Student ID (Register Number)', 'విద్యార్థి ID (రిజిస్టర్ నంబర్)', 'छात्र आईडी (रजिस्टर नंबर)', 'text', { required: true }),
    f('applicationNo', 'Application Number', 'దరఖాస్తు సంఖ్య', 'आवेदन संख्या', 'text', { required: true }),
    f('name', 'Student Name', 'విద్యార్థి పేరు', 'छात्र का नाम', 'text', { required: true }),
    f('gender', 'Gender', 'లింగం', 'लिंग', 'select', { options: GENDERS, required: true }),
    f('dob', 'Date of Birth', 'పుట్టిన తేదీ', 'जन्म तिथि', 'date', { required: true }),
    f('mobile', 'Student Mobile Number', 'విద్యార్థి మొబైల్ నంబర్', 'छात्र मोबाइल नंबर', 'phone'),
    f('email', 'Student Email', 'విద్యార్థి ఇమెయిల్', 'छात्र ईमेल', 'email'),
    f('photo', 'Student Photo', 'విద్యార్థి ఫోటో', 'छात्र फोटो', 'text', { note: 'Upload in Documents → Student Photo' }),
    f('bloodGroup', 'Blood Group', 'రక్త గ్రూపు', 'रक्त समूह', 'select', { options: BLOOD_GROUPS }),
  ] },
  { key: 'father', label: 'Father', te: 'తండ్రి', hi: 'पिता', tab: 'personal', fields: [
    f('name', 'Father Name', 'తండ్రి పేరు', 'पिता का नाम', 'text', { required: true }),
    f('mobile', 'Father Mobile Number', 'తండ్రి మొబైల్', 'पिता का मोबाइल', 'phone', { required: true }),
    f('email', 'Father Email', 'తండ్రి ఇమెయిల్', 'पिता का ईमेल', 'email'),
    f('occupation', 'Father Occupation', 'తండ్రి వృత్తి', 'पिता का व्यवसाय'),
  ] },
  { key: 'mother', label: 'Mother', te: 'తల్లి', hi: 'माता', tab: 'personal', fields: [
    f('name', 'Mother Name', 'తల్లి పేరు', 'माता का नाम', 'text', { required: true }),
    f('mobile', 'Mother Mobile Number', 'తల్లి మొబైల్', 'माता का मोबाइल', 'phone'),
    f('email', 'Mother Email', 'తల్లి ఇమెయిల్', 'माता का ईमेल', 'email'),
    f('occupation', 'Mother Occupation', 'తల్లి వృత్తి', 'माता का व्यवसाय'),
  ] },
  { key: 'guardian', label: 'Guardian', te: 'సంరక్షకుడు', hi: 'अभिभावक', tab: 'personal', fields: [
    f('name', 'Guardian Name', 'సంరక్షకుని పేరు', 'अभिभावक का नाम', 'text', { required: true }),
    f('relationship', 'Guardian Relationship', 'సంబంధం', 'संबंध', 'text', { required: true }),
    f('mobile', 'Guardian Mobile Number', 'సంరక్షకుని మొబైల్', 'अभिभावक का मोबाइल', 'phone', { required: true }),
    f('email', 'Guardian Email', 'సంరక్షకుని ఇమెయిల్', 'अभिभावक का ईमेल', 'email'),
  ] },
  { key: 'emergency', label: 'Emergency contact', te: 'అత్యవసర సంప్రదింపు', hi: 'आपातकालीन संपर्क', tab: 'personal', fields: [
    f('name', 'Emergency Contact Name', 'అత్యవసర సంప్రదింపు పేరు', 'आपातकालीन संपर्क का नाम', 'text', { required: true }),
    f('number', 'Emergency Contact Number', 'అత్యవసర నంబర్', 'आपातकालीन नंबर', 'phone', { required: true }),
  ] },
  { key: 'address', label: 'Address', te: 'చిరునామా', hi: 'पता', tab: 'address', fields: [
    f('village', 'Village / Area', 'గ్రామం / ప్రాంతం', 'गाँव / क्षेत्र', 'text', { required: true }),
    f('house', 'House Number', 'ఇంటి నంబర్', 'मकान नंबर'),
    f('street', 'Street', 'వీధి', 'गली'),
    f('mandal', 'Mandal', 'మండలం', 'मंडल'),
    f('district', 'District', 'జిల్లా', 'ज़िला', 'text', { required: true }),
    f('state', 'State', 'రాష్ట్రం', 'राज्य', 'text', { required: true }),
    f('pin', 'PIN Code', 'పిన్ కోడ్', 'पिन कोड', 'pin', { required: true }),
    f('residential', 'Residential Address', 'నివాస చిరునామా', 'आवासीय पता', 'textarea'),
  ] },
  { key: 'ssc', label: 'School / SSC', te: 'పాఠశాల / SSC', hi: 'विद्यालय / SSC', tab: 'school', fields: [
    f('school', 'Current / Previous School Name', 'పాఠశాల పేరు', 'विद्यालय का नाम', 'text', { required: true }),
    f('board', 'School Board', 'బోర్డు', 'बोर्ड', 'select', { options: BOARDS }),
    f('hallTicket', 'SSC Hall Ticket / Roll Number', 'SSC హాల్ టికెట్ నంబర్', 'SSC हॉल टिकट / रोल नंबर'),
    f('passingYear', 'SSC Passing Year', 'SSC ఉత్తీర్ణత సంవత్సరం', 'SSC उत्तीर्ण वर्ष', 'year'),
    f('marksObtained', 'SSC Marks Obtained', 'SSC పొందిన మార్కులు', 'SSC प्राप्तांक', 'number'),
    f('maxMarks', 'SSC Maximum Marks', 'SSC గరిష్ఠ మార్కులు', 'SSC अधिकतम अंक', 'number'),
    f('percentage', 'SSC Percentage', 'SSC శాతం', 'SSC प्रतिशत', 'percent', { auto: true }),
    f('grade', 'SSC Grade', 'SSC గ్రేడ్', 'SSC ग्रेड'),
  ] },
  { key: 'admission', label: 'Admission', te: 'ప్రవేశం', hi: 'प्रवेश', tab: 'admission', fields: [
    f('admissionDate', 'Admission Date', 'ప్రవేశ తేదీ', 'प्रवेश तिथि', 'date', { required: true }),
    f('academicYear', 'Academic Year', 'విద్యా సంవత్సరం', 'शैक्षणिक वर्ष', 'text', { required: true }),
    f('admissionClass', 'Admission Class', 'ప్రవేశ తరగతి', 'प्रवेश कक्षा', 'select', { options: CLASSES, required: true }),
    f('stream', 'Course / Stream', 'కోర్సు / స్ట్రీమ్', 'कोर्स / स्ट्रीम', 'select', { options: STREAMS, required: true }),
    f('track', 'Competitive Exam Track', 'పోటీ పరీక్ష ట్రాక్', 'प्रतियोगी परीक्षा ट्रैक', 'select', { options: TRACKS }),
    f('mode', 'Admission Mode', 'ప్రవేశ విధానం', 'प्रवेश मोड', 'select', { options: ADMISSION_MODES, required: true }),
    f('source', 'Admission Source', 'ప్రవేశ మూలం', 'प्रवेश स्रोत'),
    f('counsellor', 'Assigned Counsellor', 'కేటాయించిన కౌన్సెలర్', 'नियुक्त परामर्शदाता'),
    f('admissionStatus', 'Admission Status', 'ప్రవేశ స్థితి', 'प्रवेश स्थिति', 'select', { options: ADMISSION_STATUSES }),
    f('studentStatus', 'Student Status', 'విద్యార్థి స్థితి', 'छात्र स्थिति', 'select', { options: STUDENT_STATUSES, required: true }),
    f('campus', 'Campus', 'క్యాంపస్', 'कैंपस', 'select', { options: CAMPUSES, required: true }),
    f('section', 'Section', 'సెక్షన్', 'सेक्शन', 'select', { options: SECTIONS }),
    f('mentor', 'Assigned Academic Mentor', 'అకడమిక్ మెంటార్', 'शैक्षणिक मेंटर'),
    f('docsVerified', 'Documents Verified Status', 'పత్రాల ధృవీకరణ స్థితి', 'दस्तावेज़ सत्यापन स्थिति', 'select', { options: DOC_STATUSES }),
    f('parentPortal', 'Parent Portal Access Status', 'తల్లిదండ్రుల పోర్టల్ స్థితి', 'अभिभावक पोर्टल स्थिति'),
  ] },
  { key: 'bsat', label: 'BSAT-27 & discount', te: 'BSAT-27 & రాయితీ', hi: 'BSAT-27 और छूट', tab: 'admission', fields: [
    f('score', 'BSAT-27 Score', 'BSAT-27 స్కోర్', 'BSAT-27 स्कोर', 'number'),
    f('rank', 'BSAT-27 Rank', 'BSAT-27 ర్యాంక్', 'BSAT-27 रैंक', 'number', { auto: true }),
    f('discountPct', 'BSAT-27 Discount Percentage', 'రాయితీ శాతం', 'छूट प्रतिशत', 'percent'),
    f('discountAmount', 'Discount Amount', 'రాయితీ మొత్తం', 'छूट राशि', 'money'),
    f('approvedBy', 'Discount Approval By', 'ఆమోదించినవారు', 'स्वीकृतकर्ता'),
    f('approvedDate', 'Discount Approval Date', 'ఆమోద తేదీ', 'स्वीकृति तिथि', 'date'),
  ] },
  { key: 'class', label: 'Class allocation', te: 'తరగతి కేటాయింపు', hi: 'कक्षा आवंटन', tab: 'class', fields: [
    f('academicYear', 'Academic Year', 'విద్యా సంవత్సరం', 'शैक्षणिक वर्ष', 'text', { required: true }),
    f('campus', 'Campus', 'క్యాంపస్', 'कैंपस', 'select', { options: CAMPUSES, required: true }),
    f('cls', 'Class', 'తరగతి', 'कक्षा', 'select', { options: CLASSES, required: true }),
    f('stream', 'Stream', 'స్ట్రీమ్', 'स्ट्रीम', 'select', { options: STREAM_SHORT, required: true }),
    f('section', 'Section', 'సెక్షన్', 'सेक्शन', 'select', { options: SECTIONS, required: true }),
    f('classTeacher', 'Class Teacher', 'క్లాస్ టీచర్', 'कक्षा अध्यापक'),
  ] },
  { key: 'hostel', label: 'Hostel & transport', te: 'హాస్టల్ & రవాణా', hi: 'छात्रावास और परिवहन', tab: 'hostel', fields: [
    f('residential', 'Residential Status', 'నివాస స్థితి', 'आवासीय स्थिति', 'select', { options: ADMISSION_MODES, required: true }),
    f('hostelName', 'Hostel Name', 'హాస్టల్ పేరు', 'छात्रावास का नाम'),
    f('block', 'Hostel Block', 'బ్లాక్', 'ब्लॉक'),
    f('floor', 'Hostel Floor', 'అంతస్తు', 'मंज़िल'),
    f('room', 'Room Number', 'గది నంబర్', 'कमरा नंबर'),
    f('bed', 'Bed Number', 'బెడ్ నంబర్', 'बिस्तर नंबर'),
    f('joining', 'Hostel Joining Date', 'హాస్టల్ చేరిన తేదీ', 'छात्रावास प्रवेश तिथि', 'date'),
    f('leaving', 'Hostel Leaving Date', 'హాస్టల్ వదిలిన తేదీ', 'छात्रावास छोड़ने की तिथि', 'date'),
    f('allocationStatus', 'Hostel Allocation Status', 'హాస్టల్ కేటాయింపు స్థితి', 'छात्रावास आवंटन स्थिति', 'select', { options: HOSTEL_ALLOCATION }),
    f('transportRequired', 'Transport Required', 'రవాణా అవసరం', 'परिवहन आवश्यक', 'select', { options: [...YES_NO, 'N/A – Residential'] }),
    f('transportRoute', 'Transport Route', 'రవాణా మార్గం', 'परिवहन मार्ग'),
  ] },
  { key: 'fee', label: 'Fee structure', te: 'ఫీజు నిర్మాణం', hi: 'शुल्क संरचना', tab: 'fees', fields: [
    f('applicationFee', 'Application Fee', 'దరఖాస్తు ఫీజు', 'आवेदन शुल्क', 'money'),
    f('registrationFee', 'Registration Fee', 'రిజిస్ట్రేషన్ ఫీజు', 'पंजीकरण शुल्क', 'money'),
    f('courseFee', 'Course Fee', 'కోర్సు ఫీజు', 'पाठ्यक्रम शुल्क', 'money', { required: true }),
    f('miscFee', 'Miscellaneous Fee', 'ఇతర ఖర్చుల ఫీజు', 'विविध शुल्क', 'money'),
    f('concessionAmount', 'Concession Amount', 'రాయితీ మొత్తం', 'रियायत राशि', 'money'),
    f('concessionPct', 'Concession Percentage', 'రాయితీ శాతం', 'रियायत प्रतिशत', 'percent', { auto: true }),
    f('committed', 'Committed Fee', 'నిర్ణీత ఫీజు', 'प्रतिबद्ध शुल्क', 'money', { auto: true }),
    f('term1', 'Term 1 Fee', 'టర్మ్ 1 ఫీజు', 'टर्म 1 शुल्क', 'money'),
    f('term2', 'Term 2 Fee', 'టర్మ్ 2 ఫీజు', 'टर्म 2 शुल्क', 'money'),
    f('term3', 'Term 3 Fee', 'టర్మ్ 3 ఫీజు', 'टर्म 3 शुल्क', 'money'),
    f('hostelFee', 'Hostel Fee', 'హాస్టల్ ఫీజు', 'छात्रावास शुल्क', 'money'),
    f('transportFee', 'Transport Fee', 'రవాణా ఫీజు', 'परिवहन शुल्क', 'money'),
    f('otherFee', 'Other Fee', 'ఇతర ఫీజు', 'अन्य शुल्क', 'money'),
  ] },
  { key: 'entrance', label: 'Entrance exam scores', te: 'ప్రవేశ పరీక్ష స్కోర్లు', hi: 'प्रवेश परीक्षा अंक', tab: 'entrance', fields: [
    f('jeeMain', 'JEE Main Score / Percentile', 'JEE మెయిన్ స్కోర్ / పర్సెంటైల్', 'JEE मेन स्कोर / पर्सेंटाइल'),
    f('jeeAdvanced', 'JEE Advanced Score', 'JEE అడ్వాన్స్‌డ్ స్కోర్', 'JEE एडवांस्ड स्कोर'),
    f('neet', 'NEET Score', 'NEET స్కోర్', 'NEET स्कोर'),
  ] },
  { key: 'medical', label: 'Medical & safety (restricted)', te: 'వైద్య & భద్రత (పరిమితం)', hi: 'चिकित्सा और सुरक्षा (प्रतिबंधित)', tab: 'medical', fields: [
    f('allergies', 'Allergies', 'అలెర్జీలు', 'एलर्जी', 'textarea'),
    f('conditions', 'Medical Conditions', 'వైద్య పరిస్థితులు', 'चिकित्सा स्थितियाँ', 'textarea'),
    f('medication', 'Regular Medication', 'నిత్య మందులు', 'नियमित दवाएँ', 'textarea'),
    f('doctorName', 'Family Doctor', 'కుటుంబ వైద్యుడు', 'पारिवारिक डॉक्टर'),
    f('doctorPhone', 'Family Doctor Contact', 'వైద్యుని నంబర్', 'डॉक्टर का नंबर', 'phone'),
    f('consent', 'Consent to store health data', 'ఆరోగ్య సమాచార సమ్మతి', 'स्वास्थ्य डेटा सहमति', 'select', { options: YES_NO }),
    f('consentDate', 'Consent Date', 'సమ్మతి తేదీ', 'सहमति तिथि', 'date'),
  ] },
  { key: 'consent', label: 'Consent records (DPDP Act 2023)', te: 'సమ్మతి రికార్డులు (DPDP)', hi: 'सहमति रिकॉर्ड (DPDP)', tab: 'personal', fields: [
    f('given', 'Data processing consent', 'డేటా సమ్మతి', 'डेटा सहमति', 'select', { options: YES_NO }),
    f('givenBy', 'Consent given by', 'సమ్మతి ఇచ్చినవారు', 'सहमति देने वाले'),
    f('givenAt', 'Consent date', 'సమ్మతి తేదీ', 'सहमति तिथि', 'date'),
    f('purposes', 'Purposes', 'ప్రయోజనాలు', 'उद्देश्य', 'textarea'),
    f('withdrawnAt', 'Withdrawn on', 'ఉపసంహరించిన తేదీ', 'वापसी तिथि', 'date'),
  ] },
];

export const SECTION = Object.fromEntries(SECTION_DEFS.map((s) => [s.key, s])) as Record<string, SectionDef>;
export const fieldOf = (section: string, key: string) => SECTION[section]?.fields.find((x) => x.key === key);
export const ALL_FIELDS = SECTION_DEFS.flatMap((s) => s.fields.map((x) => ({ section: s.key, ...x })));

/** Labels in the user's language (staff UI language: en / te / hi). */
export const labelOf = (x: { label: string; te: string; hi: string }, lang: string) => (lang === 'te' ? x.te : lang === 'hi' ? x.hi : x.label);

export type Profile = Record<string, Record<string, string | number | null>>;

/** Section edit rights (§3 table). Super Admin and Developer edit everything. */
export const SECTION_EDITORS: Record<string, readonly string[]> = {
  student: ['admin_office', 'admission_office'], father: ['admin_office', 'admission_office'], mother: ['admin_office', 'admission_office'], guardian: ['admin_office', 'admission_office'], emergency: ['admin_office', 'admission_office'], address: ['admin_office', 'admission_office'],
  ssc: ['admin_office', 'admission_office'], admission: ['admin_office', 'admission_office'], bsat: ['admin_office', 'admission_office'], class: ['admin_office', 'admission_office', 'academic_coordinator', 'principal'], consent: ['admin_office', 'admission_office'],
  hostel: ['admin_office', 'hostel_warden', 'transport_incharge'], fee: ['accounts'], entrance: ['admin_office', 'academic_coordinator'],
  medical: ['admin_office', 'principal', 'hostel_warden', 'student_counsellor'],
};
/** Transport fields inside the hostel section belong to the transport in-charge; the warden edits the rest. */
export const TRANSPORT_FIELDS = ['transportRequired', 'transportRoute'];
