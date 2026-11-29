// matcher.js - Heuristic, Semantic, and Role-Based Matching Engine
function normalizeText(text) {
  if (!text) return '';
  return text.toLowerCase().replace(/[^a-z0-9]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Analyzes the page content, headings, and title to detect the job role
 * and automatically pick the best matching resume from profile.resumes.
 */
function detectJobRoleAndResume(pageContextText, profile) {
  if (!profile.resumes) {
    return {
      roleKey: 'default',
      resumeFile: profile.documents?.resume_path || './resume.pdf',
      roleTitle: profile.experience?.current_title || 'Software Developer'
    };
  }

  const normalizedPage = normalizeText(pageContextText);
  let bestRole = null;
  let highestScore = 0;

  for (const [key, resumeInfo] of Object.entries(profile.resumes)) {
    let score = 0;
    for (const kw of resumeInfo.keywords) {
      const normKw = normalizeText(kw);
      if (normalizedPage.includes(normKw)) {
        score += 2;
      }
    }

    if (score > highestScore) {
      highestScore = score;
      bestRole = {
        roleKey: key,
        resumeFile: resumeInfo.file,
        roleTitle: resumeInfo.title,
        matchedKeywords: highestScore
      };
    }
  }

  if (!bestRole || highestScore === 0) {
    // Default fallback to Software Developer (SD.pdf)
    const fallback = profile.resumes.default_software_dev || Object.values(profile.resumes)[0];
    return {
      roleKey: 'default_software_dev',
      resumeFile: fallback.file,
      roleTitle: fallback.title,
      matchedKeywords: 0
    };
  }

  return bestRole;
}

/**
 * Evaluates an element's context (label, placeholder, name, id, aria-label)
 * and determines which profile value maps to it.
 */
function identifyField(fieldContext, profile, selectedResumeFile) {
  const combined = normalizeText(
    `${fieldContext.label} ${fieldContext.name} ${fieldContext.id} ${fieldContext.placeholder} ${fieldContext.ariaLabel} ${fieldContext.automationId || ''}`
  );

  // Resume file upload
  if (fieldContext.type === 'file' || /resume|cv|curriculum|fileupload/i.test(combined)) {
    const filePath = selectedResumeFile || profile.documents?.resume_path || './resumes/SD.pdf';
    return { field: 'resume', value: filePath, type: 'file' };
  }

  // First name (strictly separate from last name)
  if (/first name|firstname|given name|forename|legalnamesection_firstname/i.test(combined)) {
    return { field: 'first_name', value: profile.personal?.first_name, type: 'text' };
  }

  // Last name
  if (/last name|lastname|surname|family name|legalnamesection_lastname/i.test(combined)) {
    return { field: 'last_name', value: profile.personal?.last_name, type: 'text' };
  }

  // Father's Name (must check before generic full name)
  if (/father/i.test(combined)) {
    return { field: 'father_name', value: profile.personal?.father_name, type: 'text' };
  }

  // Full name (only if not specifically first or last or father)
  if (/\b(full name|your name|applicant name|candidate name)\b/i.test(combined) || combined === 'name') {
    return { field: 'full_name', value: profile.personal?.full_name, type: 'text' };
  }

  // Email
  if (fieldContext.type === 'email' || /\b(email|e mail|email address)\b/i.test(combined)) {
    return { field: 'email', value: profile.personal?.email, type: 'text' };
  }

  // Phone
  if (fieldContext.type === 'tel' || /\b(phone|telephone|mobile|cell|contact number)\b/i.test(combined)) {
    return { field: 'phone', value: profile.personal?.phone || profile.personal?.phone_display, type: 'text' };
  }

  // LinkedIn
  if (/linkedin/i.test(combined)) {
    return { field: 'linkedin', value: profile.links?.linkedin, type: 'text' };
  }

  // GitHub
  if (/github/i.test(combined)) {
    return { field: 'github', value: profile.links?.github, type: 'text' };
  }

  // LeetCode
  if (/leetcode/i.test(combined)) {
    return { field: 'leetcode', value: profile.links?.leetcode, type: 'text' };
  }

  // Portfolio / Personal Website
  if (/portfolio|personal site|personal website|website|web site|blog|other url/i.test(combined)) {
    return { field: 'portfolio', value: profile.links?.portfolio, type: 'text' };
  }

  // Street Address
  if (/street address|address line 1|street/i.test(combined)) {
    return { field: 'address', value: profile.personal?.address, type: 'text' };
  }

  // City / Location
  if (/\b(city|current city|current location|town)\b/i.test(combined)) {
    return { field: 'city', value: profile.personal?.city, type: 'text' };
  }

  // State / Province
  if (/\b(state|province|region)\b/i.test(combined)) {
    return { field: 'state', value: profile.personal?.state, type: 'text' };
  }

  // Zip / Postal Code
  if (/\b(zip|postal code|zipcode|postcode|postal|pincode)\b/i.test(combined)) {
    return { field: 'postal_code', value: profile.personal?.postal_code, type: 'text' };
  }

  // Country
  if (/\b(country|nation)\b/i.test(combined)) {
    return { field: 'country', value: profile.personal?.country, type: 'text' };
  }

  // Current Company / Employer
  if (/current company|current employer|present employer|company name/i.test(combined)) {
    return { field: 'current_company', value: profile.experience?.current_company, type: 'text' };
  }

  // Current Title / Role
  if (/current title|job title|current role|headline/i.test(combined)) {
    return { field: 'current_title', value: profile.experience?.current_title, type: 'text' };
  }

  // Years of Experience
  if (/years of experience|total experience|work experience/i.test(combined)) {
    return { field: 'years_of_experience', value: profile.experience?.years_of_experience, type: 'text' };
  }

  // Notice Period
  if (/notice period|notice/i.test(combined)) {
    return { field: 'notice_period', value: profile.preferences?.notice_period || profile.experience?.notice_period || profile.preferences?.notice_period_days, type: 'text' };
  }

  // School / University
  if (/school|university|college|institution/i.test(combined)) {
    return { field: 'school', value: profile.education?.school, type: 'text' };
  }

  // Degree
  if (/\b(degree|highest degree)\b/i.test(combined)) {
    return { field: 'degree', value: profile.education?.degree, type: 'text' };
  }

  // Major / Field of Study
  if (/field of study|major|discipline|branch/i.test(combined)) {
    return { field: 'field_of_study', value: profile.education?.field_of_study, type: 'text' };
  }

  // Graduation Year
  if (/graduation year|year of completion|grad year/i.test(combined)) {
    return { field: 'graduation_year', value: profile.education?.graduation_year, type: 'text' };
  }

  // GPA / CGPA
  if (/\bgpa\b|\bcgpa\b/i.test(combined)) {
    return { field: 'gpa', value: profile.education?.cgpa || profile.education?.gpa, type: 'text' };
  }

  // Work Authorization / Legally authorized
  if (/legally authorized|authorized to work|legal right to work/i.test(combined)) {
    return { field: 'work_auth', value: profile.work_authorization?.legally_authorized_to_work, type: 'select_or_radio' };
  }

  // Visa Sponsorship
  if (/require.*sponsorship|sponsorship.*visa|visa sponsorship|require.*visa/i.test(combined)) {
    return { field: 'sponsorship', value: profile.work_authorization?.require_visa_sponsorship_now_or_future, type: 'select_or_radio' };
  }

  // Compensation / Expected Salary
  if (/salary|compensation|expected pay|desired pay|desired compensation|ctc/i.test(combined)) {
    return { field: 'salary', value: profile.compensation?.expected_salary, type: 'text' };
  }

  // Gender
  if (/\bgender\b|\bsex\b/i.test(combined)) {
    return { field: 'gender', value: profile.demographics_and_eeo?.gender, type: 'select_or_radio' };
  }

  // Custom and screening answers matching
  const allCustom = { ...(profile.screening_questions || {}), ...(profile.custom_answers || {}) };
  for (const [key, answer] of Object.entries(allCustom)) {
    const normKey = normalizeText(key);
    const keyWords = normKey.split(' ').filter(w => w.length > 2);
    const matchCount = keyWords.filter(w => combined.includes(w)).length;
    if (matchCount >= Math.min(2, keyWords.length)) {
      return { field: `answer_${key}`, value: answer, type: 'text' };
    }
  }

  return null;
}

module.exports = {
  detectJobRoleAndResume,
  identifyField,
  normalizeText
};
