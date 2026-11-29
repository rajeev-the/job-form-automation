// scan_500_deep.js - Deep Scanner that inspects up to 500 raw feed posts & jobs
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { generateHtmlDashboard } = require('./dashboard_generator');

function sleep(ms) {
  return new Promise(r => setTimeout(r, ms));
}

// 1. Job description qualification filter (< 2 years / freshers)
function evaluateJobDescription(text) {
  if (!text) return { isQualified: true, reason: 'Entry level posting', badge: 'Verified Entry-Level' };
  const norm = text.toLowerCase();

  const seniorRegex = /\b([3-9]|\d{2})\+?\s*(?:years?|yrs?|yr)\s*(?:of)?\s*(?:relevant|experience|exp)\b/i;
  const seniorTitles = /\b(senior software|lead engineer|principal engineer|architect|engineering manager|staff engineer|tech lead)\b/i;

  if (seniorRegex.test(norm) || seniorTitles.test(norm)) {
    const flexibleFresher = /\b(0\s*-\s*[23]|fresher|freshers|intern|internship|apprentice|trainee|college|graduate|202[4-7]|entry\s*level)\b/i;
    if (!flexibleFresher.test(norm)) {
      return { isQualified: false, reason: 'Requires 3+ years experience or senior title' };
    }
  }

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

// Location Context: Delhi, Gurugram, Noida, and Remote
const FEED_QUERIES = [
  'hiring fresher software developer (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring fresher java (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring fresher flutter (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring fresher full stack (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring intern web development (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring 2026 batch software (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring software engineer intern (Delhi OR Noida OR Gurugram OR Remote)',
  'hiring react nodejs fresher (Delhi OR Noida OR Gurugram OR Remote)'
];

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

async function run500DeepScan() {
  console.log('\n================================================================');
  console.log('   LINKEDIN 500-POST & JOB DEEP SCANNER (PAST 24 HOURS ONLY)    ');
  console.log('   Target: Freshers, Entry-Level, Interns (< 2 Yrs Exp)        ');
  console.log('================================================================\n');

  const browser = await puppeteer.connect({ browserURL: 'http://127.0.0.1:9222', defaultViewport: null });
  const page = await browser.newPage();

  let totalRawInspected = 0;
  const targetRaw = 500;
  const verifiedPosts = [];
  const verifiedJobs = [];
  const seenPostKeys = new Set();
  const seenJobUrls = new Set();

  // 1. Scan Recruiter Feed Posts (Targeting ~350 raw items across 8 queries)
  console.log('--- PHASE 1: Recruiter & Founder Feed Posts (Past 24h) ---');
  for (const query of FEED_QUERIES) {
    if (totalRawInspected >= targetRaw) break;

    const encoded = encodeURIComponent(query);
    const url = `https://www.linkedin.com/search/results/content/?keywords=${encoded}&sortBy=%22date_posted%22&datePosted=%22past-24h%22`;
    console.log(`\n🔍 Searching Feed: "${query}" (Past 24h)...`);

    try {
      await page.goto(url, { waitUntil: 'load', timeout: 35000 });
      await sleep(3000);

      // Click "Load more" repeatedly up to 8 times per query to load ~50-60 posts
      for (let scrollIdx = 0; scrollIdx < 8; scrollIdx++) {
        await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
        await sleep(1200);

        const clicked = await page.evaluate(() => {
          const btns = Array.from(document.querySelectorAll('button')).filter(b => (b.innerText || '').toLowerCase().includes('load more'));
          if (btns.length > 0) {
            btns[0].click();
            return true;
          }
          return false;
        });
        if (clicked) await sleep(1800);
      }

      // Extract all posts on the page
      const extractedPosts = await page.evaluate(() => {
        const feedMarkers = Array.from(document.querySelectorAll('*')).filter(el => (el.innerText || '').trim() === 'Feed post');
        const list = [];

        feedMarkers.forEach(marker => {
          let p = marker;
          for (let i = 0; i < 5; i++) {
            if (!p.parentElement || p.parentElement.tagName === 'MAIN' || p.parentElement.tagName === 'BODY') break;
            p = p.parentElement;
          }

          const fullText = (p.innerText || '').replace(/^Feed post\s*/i, '').trim();
          const lines = fullText.split('\n').map(l => l.trim()).filter(Boolean);

          if (lines.length >= 2 && fullText.length > 40) {
            const authorAnchor = p.querySelector('a[href*="/in/"], a[href*="/company/"]');
            let authorUrl = authorAnchor ? authorAnchor.href.split('?')[0] : '';
            const author = lines[0];
            const headline = lines.find(l => /recruiter|talent|hr|founder|co-founder|lead|ceo|manager|partner|head/i.test(l)) || lines[1] || 'Hiring Manager';
            const time = lines.find(l => /^\d+[smhd]\b/i.test(l) || /ago|minutes|hours/i.test(l)) || '< 24h ago';

            const emails = fullText.match(/\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g) || [];
            const rawLinks = fullText.match(/https?:\/\/[^\s]+/g) || [];
            let cleanApplyUrl = '';
            for (let u of rawLinks) {
              u = u.replace(/[.,)\]"'>]+$/, '').trim();
              if (u.includes('safety/go/?url=')) {
                const m = u.match(/url=([^&]+)/);
                if (m) u = decodeURIComponent(m[1]);
              }
              if (!u.includes('static.licdn') && !u.includes('emoji') && !u.includes('licdn.com') && !u.endsWith('B.Sc') && !u.endsWith('B.E')) {
                cleanApplyUrl = u;
                break;
              }
            }

            list.push({ author, headline, time, text: fullText, emails: [...new Set(emails)], authorUrl, applyUrl: cleanApplyUrl });
          }
        });
        return list;
      });

      console.log(`   Found ${extractedPosts.length} raw posts for "${query}"`);
      totalRawInspected += extractedPosts.length;

      // Filter and evaluate
      for (const p of extractedPosts) {
        const evalRes = evaluateFeedPostStrict(p);
        if (!evalRes.isHiring) continue;

        const key = (p.author + p.text.slice(0, 40)).toLowerCase();
        if (seenPostKeys.has(key)) continue;
        seenPostKeys.add(key);

        verifiedPosts.push({
          author: p.author,
          headline: p.headline,
          time: p.time,
          location: extractLocationTag(p.headline + ' ' + p.text),
          snippet: p.text.slice(0, 300) + (p.text.length > 300 ? '...' : ''),
          emails: p.emails,
          authorUrl: p.authorUrl || `https://www.linkedin.com/search/results/all/?keywords=${encodeURIComponent(p.author)}`,
          postActivityUrl: p.authorUrl ? (p.authorUrl.includes('/in/') ? p.authorUrl.replace(/\/$/, '') + '/recent-activity/all/' : p.authorUrl + '/posts/') : '',
          applyUrl: p.applyUrl,
          roleKey: evalRes.roleKey,
          matchedResume: evalRes.matchedResume
        });
      }

      console.log(`   [Progress] Raw Inspected: ${totalRawInspected} / ${targetRaw} | Qualified Leads: ${verifiedPosts.length}`);
    } catch (e) {
      console.log(`   Warning scanning "${query}":`, e.message);
    }
  }

  // 2. Scan Verified 24h Jobs in Target Locations: Delhi, Gurugram, Noida, and Remote
  console.log('\n--- PHASE 2: Verified 24h Jobs Deep Scan (Delhi, Gurugram, Noida & Remote) ---');
  for (const js of JOB_SEARCHES) {
    if (totalRawInspected >= targetRaw) break;

    const encoded = encodeURIComponent(js.keyword);
    const wtParam = js.f_WT ? `&f_WT=${js.f_WT}` : '';
    const url = `https://www.linkedin.com/jobs/search/?keywords=${encoded}&f_TPR=r86400&geoId=${js.geoId}${wtParam}`;
    console.log(`\n🔎 Searching Jobs: "${js.keyword}" in [${js.location}] (Past 24h)...`);

    try {
      await page.goto(url, { waitUntil: 'load', timeout: 35000 });
      await sleep(3000);

      // Scroll container repeatedly
      await page.evaluate(async () => {
        const scrollable = Array.from(document.querySelectorAll('*')).find(el => {
          const style = window.getComputedStyle(el);
          return (style.overflowY === 'auto' || style.overflowY === 'scroll') && el.scrollHeight > 1000;
        });
        if (scrollable) {
          for (let i = 0; i < 6; i++) {
            scrollable.scrollTop += 600;
            await new Promise(r => setTimeout(r, 400));
          }
        }
      });
      await sleep(1500);

      const foundRaw = await page.evaluate(() => {
        const links = Array.from(document.querySelectorAll('a[href*="/jobs/view/"]'));
        const list = [];
        const seen = new Set();
        links.forEach(l => {
          const href = l.href.split('?')[0];
          const title = l.innerText.trim();
          if (href && title && title.length > 2 && !seen.has(href)) {
            seen.add(href);
            let p = l;
            for (let i = 0; i < 5; i++) {
              if (!p || p.tagName === 'BODY') break;
              p = p.parentElement;
            }
            list.push({ title, url: href, cardText: p ? p.innerText.trim() : '' });
          }
        });
        return list;
      });

      console.log(`   Found ${foundRaw.length} raw job listings for "${js.keyword}" in ${js.location}`);
      totalRawInspected += foundRaw.length;

      for (const item of foundRaw) {
        if (seenJobUrls.has(item.url)) continue;
        seenJobUrls.add(item.url);

        const match = detectRoleMatch(item.title, item.cardText);
        const evalResult = evaluateJobDescription(item.cardText);

        if (evalResult.isQualified) {
          const lines = item.cardText.split('\n').map(s => s.trim()).filter(Boolean);
          let company = lines.find(l => l !== item.title && !l.includes('ago') && l.length < 50) || 'Hiring Company';
          let locTag = extractLocationTag(item.cardText + ' ' + js.location);
          let time = lines.find(l => l.includes('ago') || l.includes('hour') || l.includes('minute')) || '< 24h ago';

          verifiedJobs.push({
            title: item.title,
            company,
            location: locTag,
            postedTime: time,
            url: item.url,
            roleKey: match.roleKey,
            roleCategory: match.roleCategory,
            matchedResume: match.matchedResume,
            descriptionSnippet: item.cardText.slice(0, 200) + '...',
            verificationBadge: evalResult.badge
          });
        }
      }

      console.log(`   [Progress] Raw Inspected: ${totalRawInspected} / ${targetRaw} | Qualified Jobs: ${verifiedJobs.length}`);
    } catch (e) {
      console.log(`   Warning scanning jobs for "${js.keyword}":`, e.message);
    }
  }

  await page.close();

  console.log(`\n================================================================`);
  console.log(`🎯 DEEP SCAN COMPLETE:`);
  console.log(`   • Total Raw Items Evaluated: ${totalRawInspected}`);
  console.log(`   • Verified Qualified Jobs: ${verifiedJobs.length}`);
  console.log(`   • Qualified Recruiter / Founder Posts: ${verifiedPosts.length}`);
  console.log(`================================================================\n`);

  // Save to JSON
  const outputPath = path.join(__dirname, 'jobs_24h_verified.json');
  fs.writeFileSync(outputPath, JSON.stringify({
    timestamp: Date.now(),
    totalRawInspected,
    verifiedJobs,
    feedPosts: verifiedPosts
  }, null, 2));

  // Regenerate Dashboard
  const dashboardHtml = generateHtmlDashboard(verifiedJobs, verifiedPosts, Date.now());
  const dashboardPath = path.join(__dirname, 'jobs_dashboard.html');
  fs.writeFileSync(dashboardPath, dashboardHtml);
  console.log(`🌐 Dashboard updated: ${dashboardPath}`);

  // Reload open Chrome tab
  const pages = await browser.pages();
  const dashPage = pages.find(p => p.url().includes('jobs_dashboard.html'));
  if (dashPage) {
    await dashPage.reload();
    console.log(`🖥️  Reloaded Dashboard in Chrome!`);
  }

  browser.disconnect();
  process.exit(0);
}

run500DeepScan().catch(err => {
  console.error('Fatal error during 500 scan:', err);
  process.exit(1);
});
