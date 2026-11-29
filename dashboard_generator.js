// dashboard_generator.js - Generates a modern interactive HTML dashboard for scraped 24h jobs
const fs = require('fs');
const path = require('path');

function generateHtmlDashboard(jobs, scanTimestamp) {
  const categories = [
    { key: 'all', label: 'All Roles' },
    { key: 'java', label: 'Java Backend' },
    { key: 'flutter', label: 'Flutter / Mobile' },
    { key: 'full_stack', label: 'Full Stack' },
    { key: 'software_dev', label: 'Software Engineer' },
    { key: 'ai_network', label: 'AI & NOC' }
  ];

  const categoryCounts = {
    all: jobs.length,
    java: jobs.filter(j => j.roleKey === 'java').length,
    flutter: jobs.filter(j => j.roleKey === 'flutter').length,
    full_stack: jobs.filter(j => j.roleKey === 'full_stack').length,
    software_dev: jobs.filter(j => j.roleKey === 'default_software_dev' || j.roleKey === 'software_dev').length,
    ai_network: jobs.filter(j => j.roleKey === 'ai_network').length
  };

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>LinkedIn 24h Jobs Dashboard | Rajeev Ranjan</title>
  <style>
    :root {
      --bg: #0f172a;
      --card-bg: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --text-muted: #94a3b8;
      --primary: #38bdf8;
      --primary-hover: #0ea5e9;
      --success: #10b981;
      --accent: #8b5cf6;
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
      max-width: 1200px;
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
      padding: 4px 10px;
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
      font-size: 28px;
      letter-spacing: -0.02em;
    }
    .subtitle {
      color: var(--text-muted);
      font-size: 14px;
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
      position: relative;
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
      color: #0f172a;
      border-color: var(--primary);
      font-weight: 600;
    }
    /* Job Cards Grid */
    .job-grid {
      display: grid;
      grid-template-columns: repeat(auto-fill, minmax(360px, 1fr));
      gap: 20px;
    }
    .job-card {
      background: var(--card-bg);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 20px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      transition: transform 0.15s ease, border-color 0.15s ease;
    }
    .job-card:hover {
      transform: translateY(-2px);
      border-color: var(--primary);
    }
    .job-header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      margin-bottom: 12px;
    }
    .job-title {
      font-size: 18px;
      font-weight: 600;
      color: var(--text);
      margin: 0 0 4px 0;
      line-height: 1.3;
    }
    .company-name {
      color: var(--text-muted);
      font-size: 14px;
      font-weight: 500;
    }
    .location-text {
      color: #64748b;
      font-size: 13px;
      margin-top: 4px;
    }
    .tag-row {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin: 14px 0;
    }
    .tag {
      font-size: 12px;
      padding: 3px 8px;
      border-radius: 6px;
      font-weight: 500;
    }
    .tag-cv {
      background: rgba(139, 92, 246, 0.15);
      color: #c4b5fd;
      border: 1px solid rgba(139, 92, 246, 0.3);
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
    .tag-easy {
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
    }
    .btn-primary {
      background: var(--primary);
      color: #0f172a;
    }
    .btn-primary:hover {
      background: var(--primary-hover);
    }
    .btn-secondary {
      background: rgba(255, 255, 255, 0.05);
      color: var(--text);
      border: 1px solid var(--border);
    }
    .btn-secondary:hover {
      background: rgba(255, 255, 255, 0.1);
    }
    .empty-state {
      text-align: center;
      padding: 60px 20px;
      color: var(--text-muted);
    }
  </style>
</head>
<body>
  <div class="container">
    <header>
      <div class="badge-live">
        <div class="pulse"></div>
        Last 24 Hours Fresher Openings
      </div>
      <h1>Active Job Openings for Your Resumes</h1>
      <div class="subtitle">Scanned from your LinkedIn session on ${new Date(scanTimestamp || Date.now()).toLocaleString()} &bull; Tailored to your 5 CV categories</div>
    </header>

    <div class="metrics">
      <div class="metric-card">
        <div class="metric-val" id="count-total">${jobs.length}</div>
        <div class="metric-lbl">Total 24h Jobs Found</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.java}</div>
        <div class="metric-lbl">Java & Backend (rajeev_java.pdf)</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.flutter}</div>
        <div class="metric-lbl">Flutter / Mobile (flutter_cv.pdf)</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.full_stack}</div>
        <div class="metric-lbl">Full Stack (full_stack.pdf)</div>
      </div>
      <div class="metric-card">
        <div class="metric-val">${categoryCounts.software_dev}</div>
        <div class="metric-lbl">Software Dev (SD.pdf)</div>
      </div>
    </div>

    <div class="controls">
      <div class="search-box">
        <input type="text" class="search-input" id="search" placeholder="Search by title, company, or city..." oninput="filterJobs()">
      </div>
      <div class="filter-pills">
        <button class="pill active" onclick="setRoleFilter('all', this)">All (${jobs.length})</button>
        <button class="pill" onclick="setRoleFilter('java', this)">Java (${categoryCounts.java})</button>
        <button class="pill" onclick="setRoleFilter('flutter', this)">Flutter (${categoryCounts.flutter})</button>
        <button class="pill" onclick="setRoleFilter('full_stack', this)">Full Stack (${categoryCounts.full_stack})</button>
        <button class="pill" onclick="setRoleFilter('software_dev', this)">Software Dev (${categoryCounts.software_dev})</button>
        <button class="pill" onclick="setRoleFilter('ai_network', this)">AI & NOC (${categoryCounts.ai_network})</button>
      </div>
    </div>

    <div class="job-grid" id="jobs-container">
      ${jobs.map(j => `
        <div class="job-card" data-role="${j.roleKey}" data-title="${(j.title || '').toLowerCase()}" data-company="${(j.company || '').toLowerCase()}" data-location="${(j.location || '').toLowerCase()}">
          <div>
            <div class="job-header">
              <div>
                <h3 class="job-title">${j.title}</h3>
                <div class="company-name">${j.company}</div>
                <div class="location-text">&#128205; ${j.location || 'India'}</div>
              </div>
            </div>
            <div class="tag-row">
              <span class="tag tag-24h">&#9201; ${j.postedTime || '< 24 hours ago'}</span>
              <span class="tag tag-cv">&#128196; ${j.matchedResume}</span>
              <span class="tag tag-role">${j.roleCategory}</span>
              ${j.isEasyApply ? '<span class="tag tag-easy">&#9889; Easy Apply</span>' : ''}
            </div>
          </div>
          <div class="card-actions">
            <a href="${j.url}" target="_blank" class="btn btn-primary">Apply on LinkedIn &rarr;</a>
            <button onclick="copyLink('${j.url}')" class="btn btn-secondary">Copy Link</button>
          </div>
        </div>
      `).join('')}
    </div>
  </div>

  <script>
    let activeCategory = 'all';

    function setRoleFilter(category, btn) {
      activeCategory = category;
      document.querySelectorAll('.pill').forEach(p => p.classList.remove('active'));
      btn.classList.add('active');
      filterJobs();
    }

    function filterJobs() {
      const query = (document.getElementById('search').value || '').toLowerCase().trim();
      const cards = document.querySelectorAll('.job-card');
      let visibleCount = 0;

      cards.forEach(card => {
        const role = card.getAttribute('data-role');
        const title = card.getAttribute('data-title');
        const company = card.getAttribute('data-company');
        const location = card.getAttribute('data-location');

        const matchesCategory = (activeCategory === 'all') 
          || (activeCategory === 'software_dev' && (role === 'default_software_dev' || role === 'software_dev'))
          || (role === activeCategory);

        const matchesQuery = !query || title.includes(query) || company.includes(query) || location.includes(query);

        if (matchesCategory && matchesQuery) {
          card.style.display = 'flex';
          visibleCount++;
        } else {
          card.style.display = 'none';
        }
      });
      document.getElementById('count-total').innerText = visibleCount;
    }

    function copyLink(url) {
      navigator.clipboard.writeText(url);
      alert('Job apply link copied to clipboard!');
    }
  </script>
</body>
</html>`;

  return html;
}

module.exports = {
  generateHtmlDashboard
};
