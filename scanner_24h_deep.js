// scanner_24h_deep.js - Comprehensive 24h LinkedIn Jobs & Recruiter Feed Scanner with Qualification Filter
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { generateHtmlDashboard } = require('./dashboard_generator');

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// 1. Description Evaluator: Strictly eliminates senior (>= 3 years) roles
function evaluateJobDescription(text) {
  if (!text) return { isQualified: true, reason: 'Entry level posting', badge: 'Verified Entry-Level' };

  const norm = text.toLowerCase();

  // Explicit Senior / 3+ year disqualifiers
  const seniorRegex = /\b([3-9]|\d{2})\+?\s*(?:years?|yrs?|yr)\s*(?:of)?\s*(?:relevant|experience|exp)\b/i;
  const seniorTitles = /\b(senior software|lead engineer|principal engineer|architect|engineering manager|staff engineer|tech lead)\b/i;

  if (seniorRegex.test(norm) || seniorTitles.test(norm)) {
    // Check if it includes 0-3 years or freshers
    const flexibleFresher = /\b(0\s*-\s*[23]|fresher|freshers|intern|internship|apprentice|trainee|college|graduate|202[4-7]|entry\s*level)\b/i;
    if (!flexibleFresher.test(norm)) {
      return { isQualified: false, reason: 'Requires 3+ years experience or senior title' };
    }
  }

  // Positive qualification signals
  if (/\b(0\s*-\s*1|0\s*-\s*2|freshers?|trainee|apprentice|intern(?:ship)?|entry level|graduate)\b/i.test(norm)) {
    return { isQualified: true, reason: 'Matches 0-2 yrs / fresher criteria', badge: 'Fresher / 0-2 Yrs' };
  }

  if (/\b(b\.?tech|b\.?e|computer science|degree|202[4-7]|batch)\b/i.test(norm)) {
    return { isQualified: true, reason: 'College / degree graduate role', badge: 'Graduate / Apprentice' };
  }

  return { isQualified: true, reason: 'Entry-level candidate profile match', badge: 'Verified 24h' };
}

// 2. Strict Feed Post Evaluator: Ensures only genuine tech hiring matching candidate's exact CVs
function evaluateFeedPostStrict(p) {
  const authorHeadline = (p.author + ' ' + (p.headline || '')).toLowerCase();
  const text = (authorHeadline + ' ' + (p.text || '')).toLowerCase();

  // 1. Candidate / job seeker filter (reject aspirants, people looking for work)
  if (/aspiring|#opentowork|open to work|actively seeking|looking for (?:a )?(?:new )?(?:role|job|opportunity)|seeking (?:immediate )?(?:job|opportunity)|hire me|notice something in the junior/i.test(text)) {
    return { isHiring: false, reason: 'Candidate / Job seeker post' };
  }

  // 2. Paid placement / consultancy filter (reject spam agencies)
  if (/paid services|placement assistance|training and placement|job guarantee|charges apply|consultancy|placement services/i.test(text)) {
    return { isHiring: false, reason: 'Paid placement service / consultancy' };
  }

  // 3. Non-technical / non-engineering role filter (reject HR, Marketing, Sales, BPO)
  if (/hr internship|hr executive|human resources|talent acquisition|sales intern|marketing intern|business development|graphic design|content writer|bpo|telecaller/i.test(authorHeadline)) {
    return { isHiring: false, reason: 'Non-technical / HR / Sales role' };
  }

  // 4. Senior role filter (applied to the job requirements, not the poster's personal past work)
  const contentOnly = (p.text || '').toLowerCase();
  if (/\b([3-9]|\d{2})\+?\s*(?:years|yrs)\s*(?:of)?\s*(?:exp|experience)\b/i.test(contentOnly)) {
    return { isHiring: false, reason: 'Requires 3+ years experience' };
  }

  // 5. Must have explicit developer role match
  const isFlutter = /flutter|dart|react native|mobile developer|android/i.test(text);
  const isJava = /java|spring boot|backend/i.test(text);
  const isFullStack = /full[\s-]stack|mern|react|next\.?js|node\.?js|frontend/i.test(text);
  const isGeneralDev = /software (?:developer|engineer)|web developer|intern web|developer intern|sde|development engineer/i.test(text);
  const isNoc = /noc|network engineer|cloud engineer|devops|linux/i.test(text);

  if (!isFlutter && !isJava && !isFullStack && !isGeneralDev && !isNoc) {
    return { isHiring: false, reason: 'No software / developer role match' };
  }

  // 6. Must have active hiring intent
  if (!/we[’\']?re hiring|we are hiring|hiring:|hiring alert|is hiring|job opening|internship opportunities|send (?:your )?(?:resume|cv)|share (?:your )?(?:resume|cv)|mail (?:your )?(?:resume|cv)/i.test(text)) {
    return { isHiring: false, reason: 'No active hiring intent' };
  }

  let matchedResume = 'SD.pdf';
  let roleCategory = 'Software Developer';
  let roleKey = 'software_dev';

  if (isFlutter) {
    matchedResume = 'flutter_cv.pdf';
    roleCategory = 'Flutter / Mobile';
    roleKey = 'flutter';
  } else if (isJava && !isFullStack) {
    matchedResume = 'rajeev_java.pdf';
    roleCategory = 'Java Backend';
    roleKey = 'java';
  } else if (isFullStack) {
    matchedResume = 'full_stack.pdf';
    roleCategory = 'Full Stack Developer';
    roleKey = 'full_stack';
  } else if (isNoc) {
    matchedResume = 'Ai_cv.pdf';
    roleCategory = 'AI & NOC Engineer';
    roleKey = 'ai_network';
  }

  return { isHiring: true, matchedResume, roleCategory, roleKey };
}

// 3. Category matchers for matching CVs
function detectRoleMatch(title, content = '') {
  const t = (title + ' ' + content).toLowerCase();
  if (t.includes('flutter') || t.includes('dart') || t.includes('mobile developer') || t.includes('android')) {
    return { roleKey: 'flutter', roleCategory: 'Flutter / Mobile', matchedResume: 'flutter_cv.pdf' };
  }
  if (t.includes('java') || t.includes('spring') || t.includes('j2ee') || t.includes('backend developer')) {
    return { roleKey: 'java', roleCategory: 'Java Backend', matchedResume: 'rajeev_java.pdf' };
  }
  if (t.includes('full stack') || t.includes('mern') || t.includes('react') || t.includes('node') || t.includes('frontend')) {
    return { roleKey: 'full_stack', roleCategory: 'Full Stack Developer', matchedResume: 'full_stack.pdf' };
  }
  if (t.includes('noc') || t.includes('network') || t.includes('ai') || t.includes('machine learning') || t.includes('support engineer')) {
    return { roleKey: 'ai_network', roleCategory: 'AI & NOC Engineer', matchedResume: 'Ai_cv.pdf' };
  }
  return { roleKey: 'default_software_dev', roleCategory: 'Software Developer', matchedResume: 'SD.pdf' };
}

function extractLocationTag(combined) {
  const norm = (combined || '').toLowerCase();
  const tags = [];
  if (/remote|wfh|work from home/i.test(norm)) tags.push('Remote');
  if (/noida|greater noida/i.test(norm)) tags.push('Noida');
  if (/gurugram|gurgaon/i.test(norm)) tags.push('Gurugram');
  if (/delhi|ncr/i.test(norm) && !tags.includes('Noida') && !tags.includes('Gurugram')) tags.push('Delhi NCR');
  if (/hybrid/i.test(norm)) tags.push('Hybrid');
  return tags.length > 0 ? tags.join(' • ') : 'Delhi NCR / Remote';
}

const JOB_SEARCHES = [
  { keyword: 'Software Engineer fresher', location: 'Delhi NCR', geoId: '90009652', f_WT: '' },
  { keyword: 'Full Stack Developer fresher', location: 'Delhi NCR', geoId: '90009652', f_WT: '' },
  { keyword: 'Flutter developer fresher', location: 'Delhi NCR', geoId: '90009652', f_WT: '' },
  { keyword: 'Java developer fresher', location: 'Delhi NCR', geoId: '90009652', f_WT: '' },
  { keyword: 'Frontend React fresher', location: 'Delhi NCR', geoId: '90009652', f_WT: '' },
  { keyword: 'Software Engineer fresher Remote', location: 'Remote', geoId: '102713980', f_WT: '2' },
  { keyword: 'Full Stack Developer fresher Remote', location: 'Remote', geoId: '102713980', f_WT: '2' },
  { keyword: 'Flutter developer Remote', location: 'Remote', geoId: '102713980', f_WT: '2' },
  { keyword: 'Node.js developer intern Remote', location: 'Remote', geoId: '102713980', f_WT: '2' }
];

const POST_SEARCHES = [
  'hiring fresher software developer (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring fresher java (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring fresher flutter (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring fresher full stack (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring intern web development (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring 2026 batch software (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring software engineer intern (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring react nodejs fresher (Delhi OR Noida OR Gurugram OR Remote)'
];

async function scanJobs(page) {
  const verifiedJobs = [];
  const seenUrls = new Set();

  for (const s of JOB_SEARCHES) {
    const encoded = encodeURIComponent(s.keyword);
    const filterE = s.f_E ? `&f_E=${s.f_E}` : '';
    const url = `https://www.linkedin.com/jobs/search/?keywords=${encoded}&f_TPR=r86400${filterE}&geoId=102713980`;

    console.log(`\n🔎 [Jobs] Searching: "${s.keyword}" (Past 24h)...`);
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 35000 });
      await sleep(3000);

      // Scroll multiple times to lazy-load job cards
      for (let i = 0; i < 4; i++) {
        await page.evaluate(() => window.scrollBy(0, 800));
        await sleep(1000);
      }

      // Extract all job cards
      const foundJobs = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href*="/jobs/view/"]'));
        const list = [];
        const seen = new Set();

        links.forEach(l => {
          const href = l.href.split('?')[0];
          const title = l.innerText.trim();
          if (href && title && title.length > 2 && !seen.has(href)) {
            seen.add(href);
            // Traverse up to find container card text
            let p = l;
            for (let i = 0; i < 5; i++) {
              if (!p || p.tagName === 'BODY') break;
              p = p.parentElement;
            }
            const cardText = p ? p.innerText.trim() : '';
            const lines = cardText.split('\n').map(s => s.trim()).filter(Boolean);
            
            // Guess company and location from lines
            let company = 'Company';
            let location = 'India';
            let postedTime = '< 24h ago';

            if (lines.length > 1) {
              const compLine = lines.find(line => line !== title && !line.includes('ago') && !line.includes('Apply') && line.length < 50);
              if (compLine) company = compLine;
            }

            const timeLine = lines.find(line => line.includes('ago') || line.includes('hour') || line.includes('minute'));
            if (timeLine) postedTime = timeLine;

            const locLine = lines.find(line => (line.includes('India') || line.includes('Noida') || line.includes('Bangalore') || line.includes('Gurugram') || line.includes('Remote') || line.includes('Hybrid')) && line !== company);
            if (locLine) location = locLine;

            list.push({ title, url: href, company, location, postedTime, cardText });
          }
        });
        return list;
      });

      console.log(`   Found ${foundJobs.length} raw listings for "${s.keyword}"`);

      // Evaluate each job
      for (const item of foundJobs) {
        if (seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);

        const match = detectRoleMatch(item.title, item.cardText);

        // Fetch description by loading job directly
        try {
          const jobPage = await page.browser().newPage();
          await jobPage.goto(item.url, { waitUntil: 'load', timeout: 20000 });
          await sleep(2000);

          const desc = await jobPage.evaluate(() => {
            const main = document.querySelector('main, article, .jobs-description__content, [class*="description"]');
            return main ? main.innerText.trim() : '';
          });
          await jobPage.close();

          const evaluation = evaluateJobDescription(desc || item.cardText);
          if (evaluation.isQualified) {
            console.log(`   ✅ QUALIFIED: "${item.title}" at ${item.company} [${match.matchedResume}]`);
            verifiedJobs.push({
              title: item.title,
              company: item.company,
              location: item.location,
              postedTime: item.postedTime,
              url: item.url,
              roleKey: match.roleKey,
              roleCategory: match.roleCategory,
              matchedResume: match.matchedResume,
              descriptionSnippet: (desc || item.cardText).slice(0, 240) + '...',
              verificationBadge: evaluation.badge
            });
          } else {
            console.log(`   ❌ REJECTED: "${item.title}" at ${item.company} (${evaluation.reason})`);
          }
        } catch (e) {
          // Fallback to cardText evaluation
          const evaluation = evaluateJobDescription(item.cardText);
          if (evaluation.isQualified) {
            verifiedJobs.push({
              title: item.title,
              company: item.company,
              location: item.location,
              postedTime: item.postedTime,
              url: item.url,
              roleKey: match.roleKey,
              roleCategory: match.roleCategory,
              matchedResume: match.matchedResume,
              descriptionSnippet: item.cardText.slice(0, 200) + '...',
              verificationBadge: evaluation.badge
            });
          }
        }
      }
    } catch (err) {
      console.log(`   Warning scanning "${s.keyword}":`, err.message);
    }
  }

  return verifiedJobs;
}

async function scanFeedPosts(page) {
  const verifiedPosts = [];
  const seenSnippets = new Set();

  for (const query of POST_SEARCHES) {
    const encoded = encodeURIComponent(query);
    const url = `https://www.linkedin.com/search/results/content/?keywords=${encoded}&sortBy=%22date_posted%22&datePosted=%22past-24h%22`;

    console.log(`\n📢 [Feed] Scanning Recruiter Posts for: "${query}" (Past 24h)...`);
    try {
      await page.goto(url, { waitUntil: 'load', timeout: 35000 });
      await sleep(3500);

      // Scroll to load posts
      for (let i = 0; i < 4; i++) {
        await page.evaluate(() => window.scrollBy(0, 1000));
        await sleep(1500);
      }

      const extracted = await page.evaluate(() => {
        const list = [];
        const feedMarkers = Array.from(document.querySelectorAll('*')).filter(el => (el.innerText || '').trim() === 'Feed post');

        feedMarkers.forEach(marker => {
          let p = marker;
          for (let i = 0; i < 5; i++) {
            if (!p.parentElement || p.parentElement.tagName === 'MAIN' || p.parentElement.tagName === 'BODY') break;
            p = p.parentElement;
          }

          const fullText = (p.innerText || '').replace(/^Feed post\s*/i, '').trim();
          const lines = fullText.split('\n').map(l => l.trim()).filter(Boolean);

          if (lines.length >= 3 && fullText.length > 50) {
            const author = lines[0];
            const headline = lines.find(l => /recruiter|talent|hr|founder|co-founder|lead|ceo|manager|partner/i.test(l)) || lines[1] || 'Hiring Manager';
            const time = lines.find(l => /^\d+[smhd]\b/i.test(l) || /ago|minutes|hours/i.test(l)) || '< 24h ago';

            // Find author profile link on LinkedIn
            const authorAnchor = p.querySelector('a[href*="/in/"], a[href*="/company/"]');
            let authorUrl = authorAnchor ? authorAnchor.href.split('?')[0] : '';
            let postActivityUrl = '';
            if (authorUrl) {
              if (authorUrl.includes('/in/')) {
                postActivityUrl = authorUrl.replace(/\/$/, '') + '/recent-activity/all/';
              } else if (authorUrl.includes('/company/')) {
                postActivityUrl = authorUrl.replace(/\/$/, '') + '/posts/';
              }
            }

            // Find emails
            const emails = fullText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || [];

            // Find external application / forms links
            const rawLinks = fullText.match(/https?:\/\/[^\s]+/g) || [];
            let cleanApplyUrl = '';
            for (let u of rawLinks) {
              // Strip trailing punctuation like . , ) ] " '
              u = u.replace(/[.,)\]"'>]+$/, '').trim();
              if (u.includes('safety/go/?url=')) {
                const m = u.match(/url=([^&]+)/);
                if (m) u = decodeURIComponent(m[1]);
              }
              if (!u.includes('static.licdn') && !u.includes('emoji') && !u.includes('licdn.com') && !u.endsWith('B.Sc') && !u.endsWith('B.E') && !u.endsWith('B.Tech')) {
                cleanApplyUrl = u;
                break;
              }
            }

            list.push({
              author,
              headline,
              time,
              text: fullText,
              emails: [...new Set(emails)],
              authorUrl,
              postActivityUrl,
              applyUrl: cleanApplyUrl
            });
          }
        });

        return list;
      });

      console.log(`   Found ${extracted.length} raw posts for "${query}"`);

      for (const p of extracted) {
        const evalPost = evaluateFeedPostStrict(p);
        if (!evalPost.isHiring) continue;

        const snippetKey = p.text.slice(0, 60);
        if (seenSnippets.has(snippetKey)) continue;
        seenSnippets.add(snippetKey);

        console.log(`   🎯 QUALIFIED TECH LEAD from ${p.author} (${p.headline}) -> [${evalPost.matchedResume}]`);
        verifiedPosts.push({
          author: p.author,
          headline: p.headline,
          time: p.time,
          snippet: p.text.slice(0, 300) + (p.text.length > 300 ? '...' : ''),
          emails: p.emails,
          authorUrl: p.authorUrl,
          postActivityUrl: p.postActivityUrl,
          applyUrl: p.applyUrl,
          roleKey: evalPost.roleKey,
          matchedResume: evalPost.matchedResume
        });
      }
    } catch (err) {
      console.log(`   Warning scanning feed for "${query}":`, err.message);
    }
  }

  return verifiedPosts;
}

async function main() {
  console.log('\n=============================================================');
  console.log('   LINKEDIN 24-HOUR DEEP SCANNER & RECRUITER FEED MATCH    ');
  console.log('   Filter: Freshers, Entry-Level, < 2 Yrs Exp | Past 24h   ');
  console.log('=============================================================\n');

  const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const page = await browser.newPage();

  // 1. Scan Jobs
  const jobs = await scanJobs(page);

  // 2. Scan Recruiter Feed Posts
  const posts = await scanFeedPosts(page);

  await page.close();

  console.log(`\n=============================================================`);
  console.log(`✅ Deep Scan Complete:`);
  console.log(`   • Qualified 24h Jobs Found: ${jobs.length}`);
  console.log(`   • Direct Recruiter / Founder Posts: ${posts.length}`);
  console.log(`=============================================================\n`);

  // Save to JSON
  const outputPath = path.join(__dirname, 'jobs_24h_verified.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    timestamp: Date.now(),
    verifiedJobs: jobs,
    feedPosts: posts
  }, null, 2));
  console.log(`📁 Saved verified dataset to: ${outputPath}`);

  // Generate HTML Dashboard
  const dashboardHtml = generateHtmlDashboard(jobs, posts, Date.now());
  const dashboardPath = path.join(__dirname, 'jobs_dashboard.html');
  fs.writeFileSync(dashboardPath, dashboardHtml);
  console.log(`🌐 Updated visual dashboard: ${dashboardPath}`);

  // Refresh or open Dashboard in Chrome
  const viewPage = await browser.newPage();
  await viewPage.goto(`file://${dashboardPath}`);
  console.log(`🖥️  Opened Dashboard in Chrome: file://${dashboardPath}`);
}

main().catch(err => {
  console.error('Fatal error during scan:', err);
  process.exit(1);
});
