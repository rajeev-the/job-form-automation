// scan_linkedin.js - Scans LinkedIn for Jobs posted under 24 hours matching the 5 CVs
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { generateHtmlDashboard } = require('./dashboard_generator');

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

const SEARCH_CONFIGS = [
  {
    roleKey: 'java',
    roleCategory: 'Java Backend',
    matchedResume: 'rajeev_java.pdf',
    query: 'Java fresher apprentice intern'
  },
  {
    roleKey: 'flutter',
    roleCategory: 'Flutter / Mobile',
    matchedResume: 'flutter_cv.pdf',
    query: 'Flutter fresher intern'
  },
  {
    roleKey: 'full_stack',
    roleCategory: 'Full Stack Developer',
    matchedResume: 'full_stack.pdf',
    query: 'Full Stack MERN fresher intern'
  },
  {
    roleKey: 'default_software_dev',
    roleCategory: 'Software Developer',
    matchedResume: 'SD.pdf',
    query: 'Software Developer Apprentice fresher'
  },
  {
    roleKey: 'ai_network',
    roleCategory: 'AI & NOC Engineer',
    matchedResume: 'Ai_cv.pdf',
    query: 'NOC Network Engineer fresher'
  }
];

async function connectToChrome() {
  try {
    const browser = await puppeteer.connect({
      browserURL: 'http://127.0.0.1:9222',
      defaultViewport: null
    });
    console.log(' Connected to your Chrome browser on port 9222');
    return browser;
  } catch (err) {
    console.error('\n Could not connect to Chrome on port 9222.');
    console.log('Please ensure Chrome was started with "npm run chrome" so your logged-in LinkedIn session is accessible.');
    throw err;
  }
}

async function scrapeCategory(page, config) {
  console.log(`\n Scanning 24h jobs for [${config.roleCategory}] -> ${config.matchedResume}`);

  // LinkedIn Search URL:
  // f_TPR=r86400 (Past 24 hours)
  // f_E=1,2 (Internship, Entry level)
  // geoId=102713980 (India)
  const encodedKeywords = encodeURIComponent(config.query);
  const searchUrl = `https://www.linkedin.com/jobs/search/?keywords=${encodedKeywords}&f_TPR=r86400&f_E=1%2C2&geoId=102713980&origin=JOB_SEARCH_PAGE_SEARCH_BUTTON`;

  console.log(` Navigating to: ${searchUrl}`);
  try {
    await page.goto(searchUrl, { waitUntil: 'load', timeout: 35000 });
  } catch (e) {
    console.log('Navigation load completed with timeout catch.');
  }

  await sleep(4000);

  // Scroll down slightly to trigger lazy-loaded job cards
  await page.evaluate(() => {
    window.scrollBy(0, 600);
  });
  await sleep(2000);

  const jobs = await page.evaluate((cfg) => {
    const list = [];
    // Select all job cards in search results list
    const cards = document.querySelectorAll('.job-card-container, .jobs-search-results__list-item, [data-occludable-job-id]');

    cards.forEach(card => {
      const titleEl = card.querySelector('.job-card-list__title, .artdeco-entity-lockup__title, a[class*="job-card-list__title"]');
      const companyEl = card.querySelector('.job-card-container__primary-description, .artdeco-entity-lockup__subtitle, [class*="company-name"]');
      const locationEl = card.querySelector('.job-card-container__metadata-item, [class*="job-card-container__metadata"]');
      const timeEl = card.querySelector('time, [class*="time"], [class*="posted"]');
      const easyApplyEl = card.querySelector('[aria-label*="Easy Apply"], [class*="easy-apply"]');
      const linkEl = card.querySelector('a[href*="/jobs/view/"], a[class*="job-card-list__title"]');

      const title = titleEl ? (titleEl.innerText || titleEl.textContent).trim() : '';
      const company = companyEl ? (companyEl.innerText || companyEl.textContent).trim() : '';
      const location = locationEl ? (locationEl.innerText || locationEl.textContent).trim() : 'India';
      const postedTime = timeEl ? (timeEl.innerText || timeEl.textContent).trim() : '< 24 hours ago';
      const rawUrl = linkEl ? linkEl.getAttribute('href') : '';

      if (title && company) {
        let fullUrl = rawUrl;
        if (fullUrl && fullUrl.startsWith('/')) {
          fullUrl = 'https://www.linkedin.com' + fullUrl;
        }
        // Clean URL params to avoid tracker bloat
        if (fullUrl && fullUrl.includes('?')) {
          fullUrl = fullUrl.split('?')[0];
        }

        list.push({
          title,
          company,
          location,
          postedTime,
          url: fullUrl || 'https://www.linkedin.com/jobs/',
          isEasyApply: !!easyApplyEl,
          roleKey: cfg.roleKey,
          roleCategory: cfg.roleCategory,
          matchedResume: cfg.matchedResume
        });
      }
    });

    return list;
  }, config);

  console.log(` Found ${jobs.length} jobs for ${config.roleCategory}`);
  return jobs;
}

async function main() {
  const browser = await connectToChrome();
  const pages = await browser.pages();
  const page = pages.length > 0 ? pages[0] : await browser.newPage();

  console.log('\n================ LINKEDIN 24-HOUR JOB SCANNER ================');
  console.log('Targeting: Freshers / Apprentices / Entry-Level (Past 24 Hours)');
  console.log('Categories: Java, Flutter, Full Stack, Software Dev, AI/NOC');
  console.log('===============================================================\n');

  let allJobs = [];

  for (const config of SEARCH_CONFIGS) {
    try {
      const results = await scrapeCategory(page, config);
      allJobs.push(...results);
      await sleep(2000);
    } catch (err) {
      console.error(` Error scanning ${config.roleCategory}:`, err.message);
    }
  }

  // Deduplicate by URL or (title + company)
  const uniqueJobs = [];
  const seen = new Set();
  for (const j of allJobs) {
    const key = (j.url && j.url !== 'https://www.linkedin.com/jobs/') ? j.url : `${j.title.toLowerCase()}_${j.company.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueJobs.push(j);
    }
  }

  console.log(`\n Total Unique 24h Jobs Found: ${uniqueJobs.length}`);

  // 1. Save jobs.json
  const jsonPath = path.join(__dirname, 'jobs.json');
  fs.writeFileSync(jsonPath, JSON.stringify(uniqueJobs, null, 2));
  console.log(` Saved structured data to: ${jsonPath}`);

  // 2. Generate and save jobs_dashboard.html
  const dashboardHtml = generateHtmlDashboard(uniqueJobs, Date.now());
  const dashboardPath = path.join(__dirname, 'jobs_dashboard.html');
  fs.writeFileSync(dashboardPath, dashboardHtml);
  console.log(` Generated interactive dashboard: ${dashboardPath}`);

  // 3. Open dashboard in the browser
  console.log('\n Opening jobs_dashboard.html in your Chrome browser...');
  const fileUrl = `file://${dashboardPath}`;
  await page.goto(fileUrl);

  console.log('\n Complete! The interactive jobs dashboard is now open on your screen.');
}

main().catch(err => {
  console.error('Fatal error during job scanning:', err);
  process.exit(1);
});
