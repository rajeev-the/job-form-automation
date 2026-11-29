// fill.js - Automated Job Application Form Filler with Role-Based Matching
const puppeteer = require('puppeteer-core');
const fs = require('fs');
const path = require('path');
const { detectJobRoleAndResume, identifyField } = require('./matcher');
const { autoAcceptCookies, promptUserForField } = require('./interactionHelper');

const SCREENSHOTS_DIR = path.join(__dirname, 'screenshots');
if (!fs.existsSync(SCREENSHOTS_DIR)) {
  fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
}

async function loadProfile() {
  const profilePath = path.join(__dirname, 'profile.json');
  if (!fs.existsSync(profilePath)) {
    throw new Error(`profile.json not found at ${profilePath}`);
  }
  return JSON.parse(fs.readFileSync(profilePath, 'utf8'));
}

async function connectOrLaunchBrowser() {
  const cdpUrl = 'http://127.0.0.1:9222';
  try {
    const browser = await puppeteer.connect({
      browserURL: cdpUrl,
      defaultViewport: null
    });
    console.log(' Connected to running Chrome session on port 9222');
    return { browser, isRemote: true };
  } catch (err) {
    console.log(' No active Chrome session found on port 9222. Launching Chrome...');
    const chromePath = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
    if (!fs.existsSync(chromePath)) {
      throw new Error(`Google Chrome not found at ${chromePath}`);
    }

    const userDataDir = path.join(process.env.HOME || '', '.chrome-automation-profile');
    const browser = await puppeteer.launch({
      executablePath: chromePath,
      headless: false,
      defaultViewport: null,
      userDataDir,
      args: [
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-blink-features=AutomationControlled'
      ]
    });
    return { browser, isRemote: false };
  }
}

async function getTargetPage(browser, targetUrl) {
  const pages = await browser.pages();
  if (targetUrl) {
    const page = pages.length > 0 ? pages[0] : await browser.newPage();
    console.log(` Navigating to: ${targetUrl}`);
    await page.goto(targetUrl, { waitUntil: 'networkidle2' });
    return page;
  }

  // Find active or last page
  for (const p of pages) {
    const url = p.url();
    if (url && !url.startsWith('chrome://') && !url.startsWith('about:blank')) {
      return p;
    }
  }
  return pages[0] || await browser.newPage();
}

async function scanAndFillForm(page, profile) {
  const pageTitle = await page.title();
  const pageUrl = page.url();

  console.log(`\n Active Tab URL: ${pageUrl}`);
  console.log(` Tab Title: "${pageTitle}"`);

  // Auto-dismiss cookie consent banner if present
  await autoAcceptCookies(page);

  // 1. Take initial screenshot
  const beforeScreenshotPath = path.join(SCREENSHOTS_DIR, 'screen-before.png');
  await page.screenshot({ path: beforeScreenshotPath, fullPage: false });
  console.log(` Screenshot taken: ${beforeScreenshotPath}`);

  // 2. Extract page header, headings, and role context
  const pageContextText = await page.evaluate(() => {
    const headings = Array.from(document.querySelectorAll('h1, h2, h3, [class*="title"], [class*="role"], [class*="job"]'))
      .map(el => el.innerText || el.textContent)
      .join(' ');
    const metaTitle = document.querySelector('meta[property="og:title"]')?.content || '';
    const bodyText = (document.body?.innerText || '').slice(0, 1500);
    return `${document.title} ${metaTitle} ${headings} ${bodyText}`;
  });

  // 3. Match Role & Select Appropriate Resume
  const roleMatch = detectJobRoleAndResume(pageContextText, profile);
  console.log('\n---------------- ROLE MATCHING ----------------');
  console.log(` Matched Role Category: ${roleMatch.roleKey.toUpperCase()}`);
  console.log(` Matched Role Title:    ${roleMatch.roleTitle}`);
  console.log(` Selected Resume File:  ${roleMatch.resumeFile}`);
  console.log('------------------------------------------------\n');

  const selectedResumePath = path.resolve(__dirname, roleMatch.resumeFile);

  // 4. Discover form elements in DOM
  const formElements = await page.evaluate(() => {
    function findLabel(el) {
      if (el.labels && el.labels.length > 0) {
        return el.labels[0].innerText || el.labels[0].textContent;
      }
      if (el.id) {
        const lbl = document.querySelector(`label[for="${el.id}"]`);
        if (lbl) return lbl.innerText || lbl.textContent;
      }
      let parent = el.parentElement;
      for (let i = 0; i < 3 && parent; i++) {
        if (parent.tagName === 'LABEL') return parent.innerText || parent.textContent;
        const prev = el.previousElementSibling;
        if (prev && (prev.tagName === 'LABEL' || prev.tagName === 'SPAN' || prev.tagName === 'P')) {
          return prev.innerText || prev.textContent;
        }
        parent = parent.parentElement;
      }
      return '';
    }

    const items = [];
    const elements = document.querySelectorAll('input, textarea, select');
    elements.forEach((el, index) => {
      const style = window.getComputedStyle(el);
      const isVisible = style.display !== 'none' && style.visibility !== 'hidden' && style.opacity !== '0';
      if (!isVisible && el.type !== 'file') return;

      const tag = el.tagName.toLowerCase();
      const type = (el.getAttribute('type') || (tag === 'textarea' ? 'textarea' : 'text')).toLowerCase();
      if (type === 'hidden' || type === 'submit' || type === 'button' || type === 'image') return;

      const label = findLabel(el).trim();
      const name = el.getAttribute('name') || '';
      const id = el.getAttribute('id') || '';
      const placeholder = el.getAttribute('placeholder') || '';
      const ariaLabel = el.getAttribute('aria-label') || '';
      const automationId = el.getAttribute('data-automation-id') || '';
      const value = el.value || '';

      let options = [];
      if (tag === 'select') {
        options = Array.from(el.options).map(o => ({
          text: o.text.trim(),
          value: o.value
        }));
      }

      items.push({
        index,
        tag,
        type,
        label,
        name,
        id,
        placeholder,
        ariaLabel,
        automationId,
        currentValue: value,
        options
      });
    });

    return items;
  });

  console.log(` Discovered ${formElements.length} form field candidates on screen.`);

  const fillReport = [];

  for (const item of formElements) {
    let match = identifyField(item, profile, roleMatch.resumeFile);
    if (!match || !match.value) {
      const isRequired = (item.label || '').includes('*') || (item.ariaLabel || '').toLowerCase().includes('required');
      if (isRequired && process.stdin.isTTY) {
        const optionTexts = (item.options || []).map(o => o.text);
        const userVal = await promptUserForField(item.label || item.name, optionTexts);
        if (userVal) {
          match = { field: 'user_provided', value: userVal, type: item.tag === 'select' ? 'select' : 'text' };
        }
      }

      if (!match || !match.value) {
        fillReport.push({
          label: item.label || item.placeholder || item.name || item.id,
          status: 'SKIPPED',
          reason: 'No matching field in profile'
        });
        continue;
      }
    }

    try {
      if (item.type === 'file') {
        if (fs.existsSync(selectedResumePath)) {
          const fileInputs = await page.$$('input[type="file"]');
          let handled = false;
          for (const fileInput of fileInputs) {
            const matchesIndex = await page.evaluate((el, idx) => {
              const all = Array.from(document.querySelectorAll('input, textarea, select'));
              return all.indexOf(el) === idx;
            }, fileInput, item.index);

            if (matchesIndex) {
              await fileInput.uploadFile(selectedResumePath);
              handled = true;
              break;
            }
          }
          fillReport.push({
            label: item.label || 'Resume / CV File',
            status: handled ? 'SUCCESS' : 'FILE_ATTACHED',
            field: `resume (${path.basename(selectedResumePath)})`,
            value: selectedResumePath
          });
        } else {
          fillReport.push({
            label: item.label || 'Resume / CV File',
            status: 'WARNING',
            reason: `File not found: ${selectedResumePath}`
          });
        }
      } else if (item.tag === 'select') {
        const selectedValue = await page.evaluate((idx, targetVal) => {
          const all = Array.from(document.querySelectorAll('input, textarea, select'));
          const select = all[idx];
          if (!select || select.tagName.toLowerCase() !== 'select') return null;

          const normTarget = targetVal.toLowerCase().trim();
          let bestMatch = null;
          for (let i = 0; i < select.options.length; i++) {
            const opt = select.options[i];
            const text = opt.text.toLowerCase().trim();
            const val = opt.value.toLowerCase().trim();
            if (text === normTarget || val === normTarget || text.includes(normTarget)) {
              bestMatch = opt.value;
              break;
            }
          }

          if (bestMatch !== null) {
            select.value = bestMatch;
            select.dispatchEvent(new Event('input', { bubbles: true }));
            select.dispatchEvent(new Event('change', { bubbles: true }));
            return bestMatch;
          }
          return null;
        }, item.index, String(match.value));

        fillReport.push({
          label: item.label || item.name,
          status: selectedValue ? 'SUCCESS' : 'PARTIAL_MATCH',
          field: match.field,
          value: selectedValue || match.value
        });
      } else if (item.type === 'radio' || item.type === 'checkbox') {
        const clicked = await page.evaluate((idx) => {
          const all = Array.from(document.querySelectorAll('input, textarea, select'));
          const el = all[idx];
          if (!el) return false;
          el.checked = true;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return true;
        }, item.index);

        fillReport.push({
          label: item.label || item.name,
          status: clicked ? 'SUCCESS' : 'FAILED',
          field: match.field,
          value: match.value
        });
      } else {
        await page.evaluate((idx, val) => {
          const all = Array.from(document.querySelectorAll('input, textarea, select'));
          const input = all[idx];
          if (!input) return;

          const prototype = input.tagName.toLowerCase() === 'textarea' 
            ? window.HTMLTextAreaElement.prototype 
            : window.HTMLInputElement.prototype;
          const nativeSetter = Object.getOwnPropertyDescriptor(prototype, 'value')?.set;

          if (nativeSetter) {
            nativeSetter.call(input, val);
          } else {
            input.value = val;
          }

          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.dispatchEvent(new Event('change', { bubbles: true }));
          input.dispatchEvent(new Event('blur', { bubbles: true }));
        }, item.index, String(match.value));

        fillReport.push({
          label: item.label || item.placeholder || item.name,
          status: 'SUCCESS',
          field: match.field,
          value: String(match.value)
        });
      }
    } catch (err) {
      fillReport.push({
        label: item.label || item.name,
        status: 'ERROR',
        reason: err.message
      });
    }
  }

  // 5. Take post-fill screenshot
  const afterScreenshotPath = path.join(SCREENSHOTS_DIR, 'screen-after.png');
  await page.screenshot({ path: afterScreenshotPath, fullPage: false });
  console.log(`\n Filled form screenshot taken: ${afterScreenshotPath}`);

  // 6. Print Summary
  console.log('\n================ AUTOFILL SUMMARY REPORT ================');
  console.table(fillReport.map(r => ({
    Field: r.label || '(Unnamed)',
    MatchedAs: r.field || '-',
    Status: r.status,
    FilledValue: (r.value && r.value.length > 32) ? r.value.slice(0, 29) + '...' : (r.value || r.reason || '')
  })));
  console.log('=========================================================\n');
}

async function main() {
  const args = process.argv.slice(2);
  let targetUrl = null;
  const urlArgIndex = args.indexOf('--url');
  if (urlArgIndex !== -1 && args[urlArgIndex + 1]) {
    targetUrl = args[urlArgIndex + 1];
  }

  const profile = await loadProfile();
  const { browser, isRemote } = await connectOrLaunchBrowser();
  const page = await getTargetPage(browser, targetUrl);

  await scanAndFillForm(page, profile);

  console.log(' Form autofill complete. Please inspect your browser tab to review and submit!');
  if (!isRemote) {
    console.log(' Keeping browser open for manual review. Press Ctrl+C in terminal when finished.');
  }
}

main().catch(err => {
  console.error('Fatal error during autofill:', err);
  process.exit(1);
});
