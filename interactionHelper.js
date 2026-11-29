// interactionHelper.js - Cookie Dismissal & Interactive User Prompting
const readline = require('readline');
const fs = require('fs');
const path = require('path');

/**
 * Automatically detects and accepts cookie consent banners
 */
async function autoAcceptCookies(page) {
  try {
    const clicked = await page.evaluate(() => {
      const selectors = [
        'button[data-automation-id*="cookie"]',
        'button[id*="cookie"]',
        'button[class*="cookie"]',
        '#onetrust-accept-btn-handler',
        '#accept-cookies',
        '[aria-label*="Accept Cookies"]',
        '[aria-label*="accept all"]'
      ];

      for (const sel of selectors) {
        const btn = document.querySelector(sel);
        if (btn && btn.offsetParent !== null) {
          btn.click();
          return btn.innerText || sel;
        }
      }

      // Fallback: look for buttons with text "Accept Cookies", "Accept All", "Allow All", "I Accept", "Agree"
      const buttons = Array.from(document.querySelectorAll('button, a[role="button"], div[role="button"]'));
      const acceptBtn = buttons.find(b => {
        const t = (b.innerText || '').trim().toLowerCase();
        return (
          t === 'accept cookies' ||
          t === 'accept all' ||
          t === 'accept all cookies' ||
          t === 'allow all' ||
          t === 'i agree' ||
          t === 'i accept' ||
          t === 'agree' ||
          t === 'accept'
        );
      });

      if (acceptBtn && acceptBtn.offsetParent !== null) {
        acceptBtn.click();
        return acceptBtn.innerText.trim();
      }

      return null;
    });

    if (clicked) {
      console.log(` Accepted cookie banner: "${clicked}"`);
    }
  } catch (err) {
    // Non-blocking cookie handler
  }
}

/**
 * Prompts user in the terminal when a question or field is unknown,
 * and saves the answer into profile.json so it never gets stuck again.
 */
async function promptUserForField(fieldName, availableOptions = []) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout
  });

  return new Promise((resolve) => {
    console.log('\n================ ACTION REQUIRED ================');
    console.log(` I need your input for field: "${fieldName}"`);
    if (availableOptions && availableOptions.length > 0) {
      console.log('Available Options on Screen:');
      availableOptions.forEach((opt, idx) => console.log(`  [${idx + 1}] ${opt}`));
    }
    console.log('=================================================');

    rl.question('Please enter your preferred value or option number: ', (answer) => {
      rl.close();
      let chosenValue = answer.trim();

      // If user typed a number matching an option
      const num = parseInt(chosenValue, 10);
      if (!isNaN(num) && availableOptions[num - 1]) {
        chosenValue = availableOptions[num - 1];
      }

      // Learn this answer into profile.json
      try {
        const profilePath = path.join(__dirname, 'profile.json');
        const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
        if (!profile.screening_questions) profile.screening_questions = {};
        profile.screening_questions[fieldName.toLowerCase().trim()] = chosenValue;
        fs.writeFileSync(profilePath, JSON.stringify(profile, null, 2));
        console.log(` Saved "${chosenValue}" to profile.json for future forms!`);
      } catch (err) {
        console.error('Failed to update profile.json:', err.message);
      }

      resolve(chosenValue);
    });
  });
}

module.exports = {
  autoAcceptCookies,
  promptUserForField
};
