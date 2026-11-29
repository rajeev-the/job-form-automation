// dashboard_generator.js - Generates dual-tab dashboard for verified 24h jobs & recruiter feed posts
const fs = require('fs');
const path = require('path');

function generateHtmlDashboard(verifiedJobs = [], feedPosts = [], scanTimestamp = Date.now()) {
  const categoryCounts = {
    all: verifiedJobs.length,
    java: verifiedJobs.filter(j => j.roleKey === 'java').length,
    flutter: verifiedJobs.filter(j => j.roleKey === 'flutter').length,
    full_stack: verifiedJobs.filter(j => j.roleKey === 'full_stack').length,
    software_dev: verifiedJobs.filter(j => j.roleKey === 'default_software_dev' || j.roleKey === 'software_dev').length,
    ai_network: verifiedJobs.filter(j => j.roleKey === 'ai_network').length
  };

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LinkedIn 24h Fresher Jobs & Recruiter Feed | Rajeev Ranjan</title>
  <style>
    :root {
      --bg: #0b1120;
      --card-bg: #1e293b;
      --card-hover: #24344d;
      --border: #334155;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --primary: #38bdf8;
      --primary-hover: #0ea5e9;
      --success: #10b981;
      --accent: #a855f7;
      --warning: #f59e0b;
    }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      padding: 32px 24px;
    }
    .container {
      max-width: 1240px;
      margin: 0 auto;
    }
    header {
      margin-bottom: 28px;
    }
    .badge-live {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      background: rgba(16, 185, 129, 0.15);
      color: var(--success);
      padding: 5px 12px;
      border-radius: 9999px;
      font-size: 13px;
      font-weight: 600;
      margin-bottom: 12px;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .pulse {
      width: 8px;
      height: 8px;
      background: var(--success);
      border-radius: 50%;
      box-shadow: 0 0 8px var(--success);
    }
    h1 {
      margin: 0 0 8px 0;
      font-size: 30px;
      letter-spacing: -0.02em;
    }
    .subtitle {
      color: var(--text-muted);
      font-size: 14px;
    }
    /* Main View Switcher Tabs */
    .view-switcher {
      display: flex;
      gap: 12px;
      margin: 24px 0;
      border-bottom: 1px solid var(--border);
      padding-bottom: 16px;
    }
    .view-btn {
      background: rgba(255, 255, 255, 0.05);
      border: 1px solid var(--border);
      color: var(--text-muted);
      padding: 10px 20px;
      border-radius: 8px;
      cursor: pointer;
      font-size: 14px;
      font-weight: 600;
      display: flex;
      align-items: center;
      gap: 8px;
      transition: all 0.15s ease;
    }
    .view-btn:hover {
      background: rgba(255, 255, 255, 0.1);
      color: var(--text);
    }
    .view-btn.active {
      background: var(--primary);
      color: #0b1120;
      border-color: var(--primary);
    }
    .count-bubble {
      background: rgba(0, 0, 0, 0.25);
      padding: 2px 8px;
      border-radius: 12px;
      font-size: 12px;
    }
    /* Metrics Row */
    .metrics {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
      gap: 16px;
      margin-bottom: 24px;
    }
    .metric-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 16px;
    }
    .metric-val {
      font-size: 26px;
      font-weight: 700;
      color: var(--primary);
    }
    .metric-lbl {
      color: var(--text-muted);
      font-size: 13px;
      margin-top: 4px;
    }
    /* Controls: Search and Filters */
    .controls {
      display: flex;
      flex-wrap: wrap;
      gap: 12px;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
    }
    .search-box {
      flex: 1;
      min-width: 260px;
    }
    .search-input {
      width: 100%;
      box-sizing: border-box;
      padding: 12px 16px;
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-size: 14px;
    }
    .search-input:focus {
      outline: none;
      border-color: var(--primary);
    }
    .filter-pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .pill {
      background: var(--card-bg);
      border: 1px solid var(--border);
      color: var(--text-muted);
      padding: 8px 14px;
      border-radius: 8px;
      cursor: pointer;
      font-size: 13px;
      font-weight: 500;
      transition: all 0.15s ease;
    }
    .pill:hover, .pill.active {
      background: var(--primary);
      color: #0b1120;
      border-color: var(--primary);
      font-weight: 600;
    }
    /* Grids */
    .job-grid, .posts-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(370px, 1fr));
      gap: 20px;
    }
    .card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .card:hover {
      transform: translateY(-2px);
      border-color: var(--primary);
    }
    .card-title {
      font-size: 18px;
      font-weight: 600;
      color: var(--text);
      margin: 0 0 4px 0;
      line-height: 1.3;
    }
    .card-author {
      color: var(--text-muted);
      font-size: 14px;
      font-weight: 500;
    }
    .card-meta {
      color: #64748b;
      font-size: 13px;
      margin-top: 4px;
    }
    .snippet {
      font-size: 13px;
      color: #cbd5e1;
      margin: 12px 0;
      background: rgba(0, 0, 0, 0.2);
      padding: 10px 12px;
      border-radius: 8px;
      border-left: 3px solid var(--primary);
      max-height: 100px;
      overflow-y: auto;
    }
    .tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 12px 0;
    }
    .tag {
      font-size: 12px;
      padding: 3px 8px;
      border-radius: 6px;
      font-weight: 500;
    }
    .tag-cv {
      background: rgba(168, 85, 247, 0.15);
      color: #d8b4fe;
      border: 1px solid rgba(168, 85, 247, 0.3);
    }
    .tag-24h {
      background: rgba(16, 185, 129, 0.15);
      color: #6ee7b7;
      border: 1px solid rgba(16, 185, 129, 0.3);
    }
    .tag-role {
      background: rgba(56, 189, 248, 0.15);
      color: #7dd3fc;
      border: 1px solid rgba(56, 189, 248, 0.3);
    }
    .tag-location {
      background: rgba(245, 158, 11, 0.15);
      color: #fbbf24;
      border: 1px solid rgba(245, 158, 11, 0.3);
    }
    .tag-email {
      background: rgba(245, 158, 11, 0.15);
      color: #fcd34d;
      border: 1px solid rgba(245, 158, 11, 0.3);
    }
    .card-actions {
      display: flex;
      gap: 10px;
      margin-top: 16px;
      padding-top: 14px;
      border-top: 1px solid rgba(255, 255, 255, 0.06);
    }
    .btn {
      flex: 1;
      text-align: center;
      padding: 10px 14px;
      border-radius: 8px;
      text-decoration: none;
      font-size: 13px;
      font-weight: 600;
      transition: background 0.15s ease;
      box-sizing: border-box;
      cursor: pointer;
    }
    .btn-primary {
      background: var(--primary);
      color: #0b1120;
      border: none;
    }
    .btn-primary:hover {
      background: var(--primary-hover);
    }
    .btn-linkedin {
      background: #0a66c2;
      color: #ffffff;
      border: none;
    }
    .btn-linkedin:hover {
      background: #004182;
    }
    .btn-secondary {
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      border: 1px solid var(--border);
    }
    .btn-secondary:hover {
      background: rgba(255, 255, 255, 0.1);
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="badge-live">
        <div class="pulse"></div>
        Verified Under 24h &bull; Freshers & Apprentices Only
      </div>
      <h1>LinkedIn Hiring Feed & 24h Verified Jobs</h1>
      <div class="subtitle">Scanned with deep description filtering &bull; Filtered for entry-level (< 2 years) &bull; Tailored to your 5 CVs</div>
    </header>

    <div class="metrics">
      <div class="metric-card">
        <div class="metric-val" id="count-total">${verifiedJobs.length}</div>
        <div class="metric-lbl">Verified 24h Job Listings</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${feedPosts.length}</div>
        <div class="metric-lbl">Direct Recruiter Hiring Posts</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.java}</div>
        <div class="metric-lbl">Java Backend (rajeev_java.pdf)</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.flutter}</div>
        <div class="metric-lbl">Flutter / Mobile (flutter_cv.pdf)</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.full_stack}</div>
        <div class="metric-lbl">Full Stack (full_stack.pdf)</div>
      </div>
    </div>

    <!-- View Switcher Tabs -->
    <div class="view-switcher">
      <button class="view-btn active" id="tab-btn-jobs" onclick="switchView('jobs')">
        Verified Job Listings
        <span class="count-bubble">${verifiedJobs.length}</span>
      </button>
      <button class="view-btn" id="tab-btn-posts" onclick="switchView('posts')">
        Recruiter & Founder Feed Posts
        <span class="count-bubble">${feedPosts.length}</span>
      </button>
    </div>

    <!-- Controls -->
    <div class="controls">
      <div class="search-box">
        <input type="text" class="search-input" id="search" placeholder="Search by title, company, skills, or city..." oninput="filterContent()">
      </div>
      <div class="filter-pills" id="role-pills">
        <span style="font-size: 13px; color: var(--text-muted); align-self: center; margin-right: 6px;">Role:</span>
        <button class="pill active" onclick="setRoleFilter('all', this)">All</button>
        <button class="pill" onclick="setRoleFilter('java', this)">Java (${categoryCounts.java})</button>
        <button class="pill" onclick="setRoleFilter('flutter', this)">Flutter (${categoryCounts.flutter})</button>
        <button class="pill" onclick="setRoleFilter('full_stack', this)">Full Stack (${categoryCounts.full_stack})</button>
        <button class="pill" onclick="setRoleFilter('software_dev', this)">Software Dev (${categoryCounts.software_dev})</button>
        <button class="pill" onclick="setRoleFilter('ai_network', this)">AI & NOC (${categoryCounts.ai_network})</button>
      </div>
      <div class="filter-pills" id="loc-pills" style="margin-top: 10px;">
        <span style="font-size: 13px; color: var(--text-muted); align-self: center; margin-right: 6px;">Target City:</span>
        <button class="pill active" onclick="setLocationFilter('all', this)">All Locations</button>
        <button class="pill" onclick="setLocationFilter('delhi', this)">📍 Delhi</button>
        <button class="pill" onclick="setLocationFilter('gurugram', this)">📍 Gurugram</button>
        <button class="pill" onclick="setLocationFilter('noida', this)">📍 Noida</button>
        <button class="pill" onclick="setLocationFilter('remote', this)">🏠 Remote / WFH</button>
      </div>
    </div>

    <!-- View 1: Verified Job Listings -->
    <div class="job-grid" id="view-jobs">
      ${verifiedJobs.map(j => `
        <div class="card job-card" data-role="${j.roleKey}" data-title="${(j.title || '').toLowerCase()}" data-company="${(j.company || '').toLowerCase()}" data-location="${(j.location || '').toLowerCase()}">
          <div>
            <h3 class="card-title">${j.title}</h3>
            <div class="card-author">${j.company}</div>
            <div class="card-meta">&#128205; ${j.location || 'India'}</div>

            ${j.descriptionSnippet ? `<div class="snippet">${j.descriptionSnippet}</div>` : ''}

            <div class="tag-row">
              <span class="tag tag-24h">&#9201; ${j.postedTime || '< 24h ago'}</span>
              <span class="tag tag-cv">&#128196; ${j.matchedResume}</span>
              <span class="tag tag-role">${j.roleCategory}</span>
              <span class="tag tag-location">&#128205; ${j.location || 'Delhi NCR / Remote'}</span>
              ${j.verificationBadge ? `<span class="tag" style="background:rgba(16,185,129,0.15);color:#34d399;">&#10004; ${j.verificationBadge}</span>` : ''}
            </div>
          </div>
          <div class="card-actions">
            <a href="${j.url}" target="_blank" class="btn btn-primary">Apply Now &rarr;</a>
            <button onclick="copyToClipboard('${j.url}', this, 'Link Copied!')" class="btn btn-secondary">Copy Link</button>
          </div>
        </div>
      `).join('')}
    </div>

    <!-- View 2: Direct Recruiter & Founder Posts -->
    <div class="posts-grid" id="view-posts" style="display: none;">
      ${feedPosts.map(p => {
        const applyTarget = p.applyUrl || p.applyLink || '';
        const linkedinTarget = p.authorUrl || p.postActivityUrl || (p.link ? p.link : '');
        const primaryLink = applyTarget || linkedinTarget || `https://www.linkedin.com/search/results/content/?keywords=${encodeURIComponent(p.author || 'recruiter')}`;
        const copyTarget = linkedinTarget || applyTarget || (p.emails && p.emails.length > 0 ? p.emails[0] : '');

        return `
        <div class="card post-card" data-role="${p.roleKey || 'all'}" data-title="${(p.author || '').toLowerCase()}" data-company="${(p.headline || '').toLowerCase()}" data-location="${((p.location || p.headline || p.snippet || 'remote')).toLowerCase()}">
          <div>
            <h3 class="card-title">${p.author}</h3>
            <div class="card-author">${p.headline || 'Recruiter / Founder'}</div>
            <div class="card-meta">&#9201; ${p.time || '< 24h ago'} &bull; &#128205; ${p.location || 'Delhi NCR / Remote'}</div>

            <div class="snippet">${p.snippet}</div>

            <div class="tag-row">
              <span class="tag tag-24h">&#9201; Fresh Feed Post</span>
              <span class="tag tag-cv">&#128196; ${p.matchedResume || 'SD.pdf'}</span>
              <span class="tag tag-location">&#128205; ${p.location || 'Delhi NCR / Remote'}</span>
              ${p.emails && p.emails.length > 0 ? p.emails.map(e => `<span class="tag tag-email">&#9993; ${e}</span>`).join('') : ''}
              ${applyTarget ? `<span class="tag" style="background:rgba(56,189,248,0.15);color:#38bdf8;">&#128279; External Apply Form</span>` : ''}
            </div>
          </div>
          <div class="card-actions" style="flex-wrap: wrap;">
            ${applyTarget ? `<a href="${applyTarget}" target="_blank" class="btn btn-primary" title="Open external job application link">Apply via Form / Site &rarr;</a>` : ''}
            ${linkedinTarget ? `<a href="${linkedinTarget}" target="_blank" class="btn btn-linkedin" title="Open recruiter profile on LinkedIn">View on LinkedIn &rarr;</a>` : (!applyTarget ? `<a href="${primaryLink}" target="_blank" class="btn btn-linkedin">View on LinkedIn &rarr;</a>` : '')}
            ${p.emails && p.emails.length > 0 ? `<button onclick="copyToClipboard('${p.emails[0]}', this, 'Email Copied!')" class="btn btn-secondary" title="Copy recruiter email address">&#128203; Copy Email</button>` : ''}
            <button onclick="copyToClipboard('${copyTarget}', this, 'Link Copied!')" class="btn btn-secondary" title="Copy profile or post URL to clipboard">&#128279; Copy Link</button>
          </div>
        </div>
        `;
      }).join('')}
    </div>
  </div>

  <script>
    let currentView = 'jobs';
    let activeRole = 'all';

    function switchView(view) {
      currentView = view;
      document.querySelectorAll('.view-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('tab-btn-' + view).classList.add('active');

      if (view === 'jobs') {
        document.getElementById('view-jobs').style.display = 'grid';
        document.getElementById('view-posts').style.display = 'none';
      } else {
        document.getElementById('view-jobs').style.display = 'none';
        document.getElementById('view-posts').style.display = 'grid';
      }
      filterContent();
    }

    let activeLoc = 'all';

    function setRoleFilter(role, btn) {
      activeRole = role;
      document.querySelectorAll('#role-pills .pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      filterContent();
    }

    function setLocationFilter(loc, btn) {
      activeLoc = loc;
      document.querySelectorAll('#loc-pills .pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      filterContent();
    }

    function filterContent() {
      const q = (document.getElementById('search').value || '').toLowerCase().trim();
      const activeContainer = currentView === 'jobs' ? document.getElementById('view-jobs') : document.getElementById('view-posts');
      const cards = activeContainer.querySelectorAll('.card');

      cards.forEach(card => {
        const role = card.getAttribute('data-role');
        const title = card.getAttribute('data-title');
        const company = card.getAttribute('data-company');
        const loc = (card.getAttribute('data-location') || '').toLowerCase();

        const matchesRole = (activeRole === 'all') 
          || (activeRole === 'software_dev' && (role === 'default_software_dev' || role === 'software_dev'))
          || (role === activeRole);

        const matchesLoc = (activeLoc === 'all')
          || (activeLoc === 'delhi' && (loc.includes('delhi') || loc.includes('ncr')))
          || (activeLoc === 'noida' && (loc.includes('noida') || loc.includes('greater noida')))
          || (activeLoc === 'gurugram' && (loc.includes('gurugram') || loc.includes('gurgaon')))
          || (activeLoc === 'remote' && (loc.includes('remote') || loc.includes('wfh') || loc.includes('hybrid') || loc.includes('work from home')));

        const matchesText = !q || title.includes(q) || company.includes(q) || loc.includes(q) || card.innerText.toLowerCase().includes(q);

        if (matchesRole && matchesLoc && matchesText) {
          card.style.display = 'flex';
        } else {
          card.style.display = 'none';
        }
      });
    }

    function copyToClipboard(text, btn, successLabel = 'Copied!') {
      if (!text || text.trim() === '') {
        alert('No link or email available to copy for this item.');
        return;
      }
      const originalHtml = btn.innerHTML;
      const setSuccess = () => {
        btn.innerHTML = '&#10004; ' + successLabel;
        btn.style.background = '#10b981';
        btn.style.color = '#ffffff';
        btn.style.borderColor = '#10b981';
        setTimeout(() => {
          btn.innerHTML = originalHtml;
          btn.style.background = '';
          btn.style.color = '';
          btn.style.borderColor = '';
        }, 2200);
      };

      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(setSuccess).catch(() => fallbackCopy(text, setSuccess));
      } else {
        fallbackCopy(text, setSuccess);
      }

      function fallbackCopy(val, callback) {
        const ta = document.createElement('textarea');
        ta.value = val;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.left = '-9999px';
        ta.style.top = '-9999px';
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        try {
          document.execCommand('copy');
          callback();
        } catch (err) {
          prompt('Copy manually with Ctrl+C / Cmd+C:', val);
        }
        document.body.removeChild(ta);
      }
    }
  </script>
</body>
</html>`;

  return html;
}

module.exports = {
  generateHtmlDashboard
};
