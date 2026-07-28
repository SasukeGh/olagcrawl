/**
 * OLAG SHS Exam Portal Scraper
 * Version: 1.0.0
 * Publisher: Kwabena Osei-Nketiah (osei.nket)
 * Known Issues: Class Position and Aggregate metadata WILL fail.Dont stress me.
 */

(async () => {
  function askInt(label, def, min = 0, max = Infinity) {
    while (true) {
      const raw = window.prompt(label, String(def));
      if (raw === null) throw new Error("Cancelled by user.");
      const val = parseInt(raw.trim(), 10);
      if (!Number.isNaN(val) && val >= min && val <= max) return val;
      console.warn("Invalid input, try again.");
    }
  }

  const START = askInt("Start ID:", 5910, 0);
  const END = askInt("End ID:", START + 20, START);
  const CONCURRENCY = askInt("Concurrency (1-30):", 5, 1, 30);
  const includeRaw = window.prompt("Include results? (y/n)", "y");
  const INCLUDE_GRADES = includeRaw ? includeRaw.trim().toLowerCase().startsWith("y") : true;

  const REQUEST_TIMEOUT_MS = 15000;
  const DELAY_MS = 50;
  const BASE_URL = "https://portal.olagshs.edu.gh/parent/home.php?page=10&std=";
  const MAX_RETRIES = 2;

  const totalToScan = END - START + 1;
  const results = [];
  let completedCount = 0;

  const overlay = document.createElement("div");
  overlay.id = "__scraper_overlay";
  overlay.style.cssText = "position:fixed;bottom:20px;right:20px;z-index:999999;background:#0f172a;color:#f8fafc;padding:16px 20px;border-radius:12px;font-family:sans-serif;font-size:14px;min-width:280px;border:1px solid #334155;";
  overlay.innerHTML = '<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;"><strong style="color:#38bdf8;">OLAG Scraper Active</strong><span id="__scraper_pct" style="font-weight:bold;color:#3ecf8e;">0%</span></div><div style="background:#1e293b;border-radius:6px;height:8px;overflow:hidden;margin-bottom:8px;"><div id="__scraper_bar" style="background:#38bdf8;width:0%;height:100%;transition:width 0.2s;"></div></div><div id="__scraper_status" style="font-size:12px;color:#94a3b8;">Initializing...</div>';
  document.body.appendChild(overlay);

  function updateUIProgress(currentId = null) {
    const pct = Math.floor((completedCount / totalToScan) * 100);
    const bar = document.getElementById("__scraper_bar");
    const pctText = document.getElementById("__scraper_pct");
    const statusText = document.getElementById("__scraper_status");
    if (bar) bar.style.width = pct + "%";
    if (pctText) pctText.innerText = pct + "%";
    if (statusText) statusText.innerText = currentId ? "Processing ID: " + currentId + " (" + completedCount + "/" + totalToScan + ")" : "Done (" + completedCount + "/" + totalToScan + ")";
  }

  function parseStudentName(doc, html) {
    const elements = Array.from(doc.querySelectorAll("h4, div, td, span"));
    for (const el of elements) {
      const txt = (el.textContent || "").trim();
      if (txt.includes("NAME:")) {
        const parts = txt.split("NAME:");
        if (parts[1]) {
          const cleaned = parts[1].split("\n")[0].replace(/CLASS.*/i, "").trim().replace(/\s+/g, " ");
          if (cleaned.length > 2) return cleaned;
        }
      }
    }
    const bodyTxt = doc.body ? doc.body.textContent || "" : html || "";
    const match = bodyTxt.match(/NAME:\s*([A-Z\s\-']+?)(?=\s*CLASS|\s*ID|\s*<|\n|$)/i);
    if (match && match[1] && match[1].trim().length > 2) return match[1].trim().replace(/\s+/g, " ");
    return null;
  }

  function parseExamRecords(doc) {
    const allTables = Array.from(doc.querySelectorAll("table"));
    const reportTables = allTables.filter(t => {
      const txt = t.textContent || "";
      return txt.includes("Total Score") || txt.includes("Class Score") || txt.includes("Exams Score") || txt.includes("Subject");
    });

    if (reportTables.length === 0) return { hasExams: false, terms: [] };

    const termsData = [];

    reportTables.forEach((table, index) => {
      const rows = Array.from(table.querySelectorAll("tr"));
      const validSubjects = [];
      const termTitle = "Term " + (index + 1);

      let rawScore = "N/A", averageScore = "N/A", aggregate = "N/A", classPosition = "N/A";

      rows.forEach(row => {
        if (row.closest("thead") || row.querySelector("th")) return;

        const cells = Array.from(row.querySelectorAll("td")).map(c => c.textContent.trim());
        const rowText = row.textContent.trim();

        for (let i = 0; i < cells.length; i++) {
          const cellText = cells[i].toUpperCase();

          if ((cellText.includes("POSITION") || cellText.includes("CLASS POS")) && cells[i + 1]) {
            const val = cells[i + 1];
            if (val && !val.toUpperCase().includes("REMARK") && !val.toUpperCase().includes("GRADE")) {
              classPosition = val;
            }
          }
          if ((cellText.includes("AGGREGATE") || cellText.includes("TOTAL AGG")) && cells[i + 1]) {
            const val = cells[i + 1];
            if (val && !isNaN(parseInt(val, 10))) {
              aggregate = val;
            }
          }
          if (cellText.includes("TOTAL RAW") && cells[i + 1]) rawScore = cells[i + 1];
          if (cellText.includes("AVERAGE") && cells[i + 1]) averageScore = cells[i + 1];
        }

        if (!rowText || rowText.includes("01-Jan-1970") || rowText.includes("CORE SUBJECTS") ||
            rowText.includes("ELECTIVE SUBJECTS") || rowText.includes("OTHER SUBJECTS") ||
            rowText.includes("Total Raw Score") || rowText.includes("AGGREGATE") || 
            rowText.includes("Class Position") || (rowText.includes("Class Score") && cells.length < 5)) {
          return;
        }

        if (cells.length >= 5) {
          let offset = (/^\d+\.?$/.test(cells[0])) ? 1 : 0;
          const subject = cells[offset];
          
          if (subject && !subject.toUpperCase().includes("POSITION") && !subject.toUpperCase().includes("TOTAL")) {
            const classScore = cells[offset + 1] || "-";
            const examScore = cells[offset + 2] || "-";
            const totalScore = cells[offset + 3] || "-";
            const grade = cells[offset + 4] || "-";
            const position = cells[offset + 5] || "-";

            if (/^[A-F][1-9]?$/i.test(grade) || !isNaN(parseFloat(totalScore))) {
              validSubjects.push({ subject, classScore, examScore, totalScore, grade, position });
            }
          }
        }
      });

      const container = table.closest(".tab-pane, .tab-content, div") || table.parentElement;
      const containerText = container ? container.textContent : "";

      if (aggregate === "N/A") {
        const m = containerText.match(/AGGREGATE\s*[:\t\-]*\s*(\d+)/i);
        if (m) aggregate = m[1];
      }
      if (classPosition === "N/A") {
        const m = containerText.match(/(?:CLASS\s*)?POSITION\s*[:\t\-]*\s*(\d+(?:ST|ND|RD|TH)?)/i);
        if (m && !m[1].toUpperCase().includes("REMARK")) classPosition = m[1];
      }
      if (rawScore === "N/A") {
        const m = containerText.match(/TOTAL\s*RAW\s*SCORE\s*[:\t\-]*\s*([\d.]+)/i);
        if (m) rawScore = m[1];
      }
      if (averageScore === "N/A") {
        const m = containerText.match(/AVERAGE\s*(?:MARKS|SCORE)?\s*[:\t\-]*\s*([\d.]+)/i);
        if (m) averageScore = m[1];
      }

      if (validSubjects.length > 0) {
        termsData.push({
          termName: termTitle,
          meta: { rawScore, averageScore, aggregate, classPosition },
          subjects: validSubjects
        });
      }
    });

    return { hasExams: termsData.length > 0, terms: termsData };
  }

  async function fetchOneAttempt(id) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(BASE_URL + id, { credentials: "include", signal: controller.signal });
      clearTimeout(timer);
      if (!res.ok) throw new Error("HTTP " + res.status);
      const html = await res.text();
      const doc = new DOMParser().parseFromString(html, "text/html");
      const name = parseStudentName(doc, html);
      if (!name) return { id, name: null, hasExams: false, status: "missing" };
      const examData = parseExamRecords(doc);
      return { id, name, hasExams: examData.hasExams, terms: examData.terms || [], status: examData.hasExams ? "found_with_exams" : "no_exam_records" };
    } catch (err) {
      clearTimeout(timer);
      throw err;
    }
  }

  async function fetchOne(id) {
    for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
      try {
        const res = await fetchOneAttempt(id);
        completedCount++;
        updateUIProgress(id);
        return res;
      } catch (err) {
        if (attempt === MAX_RETRIES) break;
        await new Promise(r => setTimeout(r, 400 * Math.pow(2, attempt)));
      }
    }
    completedCount++;
    updateUIProgress(id);
    return { id, name: null, hasExams: false, terms: [], status: "error" };
  }

  const ids = [];
  for (let i = START; i <= END; i++) ids.push(i);
  const t0 = performance.now();
  let idx = 0;

  async function worker() {
    while (idx < ids.length) {
      const id = ids[idx++];
      const r = await fetchOne(id);
      results.push(r);
      if (DELAY_MS > 0) await new Promise(res => setTimeout(res, DELAY_MS));
    }
  }

  await Promise.all(Array.from({ length: Math.min(CONCURRENCY, ids.length) }, worker));

  const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
  results.sort((a, b) => a.id - b.id);
  const activeRecords = results.filter(r => r.status === "found_with_exams");

  setTimeout(() => overlay.remove(), 2000);

  function buildSubjectRows(subjects) {
    if (!subjects || !Array.isArray(subjects)) return "";
    return subjects.map(s => 
      '<tr>' +
        '<td>' + (s.subject || "-") + '</td>' +
        '<td>' + (s.classScore || "-") + '</td>' +
        '<td>' + (s.examScore || "-") + '</td>' +
        '<td><strong>' + (s.totalScore || "-") + '</strong></td>' +
        '<td><strong>' + (s.grade || "-") + '</strong></td>' +
        '<td>' + (s.position || "-") + '</td>' +
      '</tr>'
    ).join('');
  }

  function buildTermSections(terms) {
    if (!terms || !Array.isArray(terms)) return "";
    return terms.map(t => {
      const meta = t.meta || {};
      return '<div class="term-section">' +
        '<div class="term-title"><span>' + (t.termName || "TERM").toUpperCase() + '</span></div>' +
        '<div class="meta-pills">' +
          '<div class="pill">Class Position: <span>' + (meta.classPosition || "N/A") + '</span></div>' +
          '<div class="pill">Aggregate: <span>' + (meta.aggregate || "N/A") + '</span></div>' +
          '<div class="pill">Total Raw Score: <span>' + (meta.rawScore || "N/A") + '</span></div>' +
          '<div class="pill">Average Marks: <span>' + (meta.averageScore || "N/A") + '</span></div>' +
        '</div>' +
        '<table class="grades-table">' +
          '<thead>' +
            '<tr><th>Subject</th><th>Class Score</th><th>Exam Score</th><th>Total Score</th><th>Grade</th><th>Subject Position</th></tr>' +
          '</thead>' +
          '<tbody>' + buildSubjectRows(t.subjects) + '</tbody>' +
        '</table>' +
      '</div>';
    }).join('');
  }

  function buildStudentRows(records) {
    if (!records || !Array.isArray(records)) return "";
    return records.map((r, i) => {
      const termsList = r.terms || [];
      const termLabel = termsList.length + ' ' + (termsList.length === 1 ? 'Term' : 'Terms');
      const studentName = r.name || "Unknown Student";
      const studentId = r.id != null ? r.id : "N/A";

      let rowHtml = 
        '<tr class="student-row" onclick="toggleDetails(' + i + ', event)">' +
          '<td><strong>' + studentId + '</strong></td>' +
          '<td><strong>' + studentName + '</strong></td>' +
          '<td><span class="badge">' + termLabel + '</span></td>' +
          '<td style="color:#38bdf8;">' + (INCLUDE_GRADES ? 'Click to Expand &#9660;' : 'Available') + '</td>' +
        '</tr>';

      if (INCLUDE_GRADES) {
        rowHtml += 
          '<tr id="details-' + i + '" class="hidden">' +
            '<td colspan="4" style="padding:1.5rem;background:#162032;">' +
              '<div class="details-header">' +
                '<h2 style="margin:0;color:#f8fafc;font-size:1.2rem;">' + studentName + ' (' + studentId + ')</h2>' +
                '<button class="print-btn" onclick="printStudent(' + i + ')">Print Data</button>' +
              '</div>' +
              buildTermSections(termsList) +
            '</td>' +
          '</tr>';
      }
      return rowHtml;
    }).join('');
  }

  function generateHTMLReport() {
    const htmlContent = 
'<!DOCTYPE html>' +
'<html lang="en"><head><meta charset="UTF-8"><title>OLAG SHS Records</title>' +
'<style>' +
'body{font-family:system-ui,-apple-system,sans-serif;background:#0f172a;color:#f8fafc;padding:2rem;margin:0;}' +
'.container{max-width:1200px;margin:0 auto;}' +
'.header{border-bottom:1px solid #334155;padding-bottom:1rem;margin-bottom:1.5rem;display:flex;justify-content:space-between;align-items:center;}' +
'h1{font-size:1.5rem;margin:0;color:#38bdf8;}' +
'.stats{display:flex;gap:1rem;margin-bottom:1.5rem;}' +
'.card{background:#1e293b;padding:1rem;border-radius:8px;flex:1;border:1px solid #334155;}' +
'.card .val{font-size:1.5rem;font-weight:bold;color:#38bdf8;}' +
'.search-box{width:100%;padding:0.75rem;border-radius:6px;border:1px solid #334155;background:#1e293b;color:#fff;margin-bottom:1.5rem;box-sizing:border-box;}' +
'table{width:100%;border-collapse:collapse;background:#1e293b;border-radius:8px;overflow:hidden;margin-bottom:1rem;}' +
'th,td{padding:0.75rem 1rem;text-align:left;border-bottom:1px solid #334155;}' +
'th{background:#334155;color:#94a3b8;font-weight:600;text-transform:uppercase;font-size:0.75rem;}' +
'tr.student-row{cursor:pointer;transition:background 0.15s;}' +
'tr.student-row:hover{background:#283548;}' +
'.badge{background:#0284c7;color:#fff;padding:0.2rem 0.5rem;border-radius:4px;font-size:0.8rem;}' +
'.details-header{display:flex;justify-content:space-between;align-items:center;margin-bottom:1.5rem;border-bottom:1px solid #334155;padding-bottom:1rem;}' +
'.print-btn{background:#38bdf8;color:#0f172a;border:none;padding:0.5rem 1rem;border-radius:6px;font-weight:bold;cursor:pointer;transition:background 0.15s;}' +
'.print-btn:hover{background:#0284c7;color:#fff;}' +
'.term-section{background:#0f172a;border:1px solid #334155;border-radius:8px;padding:1rem;margin-bottom:1.5rem;}' +
'.term-title{font-size:1rem;font-weight:bold;color:#38bdf8;margin-bottom:0.5rem;}' +
'.meta-pills{display:flex;gap:0.8rem;flex-wrap:wrap;margin-bottom:1rem;}' +
'.pill{background:#1e293b;border:1px solid #334155;padding:0.4rem 0.8rem;border-radius:4px;font-size:0.85rem;color:#cbd5e1;}' +
'.pill span{color:#38bdf8;font-weight:bold;}' +
'.grades-table{width:100%;font-size:0.875rem;background:transparent;}' +
'.grades-table th{background:#1e293b;}' +
'.grades-table td{border-bottom:1px solid #1e293b;}' +
'.hidden{display:none;}' +
'</style></head><body>' +
'<div class="container">' +
  '<div class="header"><h1>OLAG SHS Academic Records</h1><span>Range: ' + START + ' – ' + END + '</span></div>' +
  '<div class="stats">' +
    '<div class="card"><div>Scanned Range</div><div class="val">' + START + ' - ' + END + '</div></div>' +
    '<div class="card"><div>Active Records</div><div class="val">' + activeRecords.length + '</div></div>' +
    '<div class="card"><div>Execution Time</div><div class="val">' + elapsed + 's</div></div>' +
  '</div>' +
  '<input type="text" id="search" class="search-box" placeholder="Search by student name or ID..." onkeyup="filterTable()">' +
  '<table id="recordsTable">' +
    '<thead><tr><th>Student ID</th><th>Full Name</th><th>Available Terms</th><th>Exam Details</th></tr></thead>' +
    '<tbody>' + buildStudentRows(activeRecords) + '</tbody>' +
  '</table>' +
'</div>' +
'<script>' +
  'function toggleDetails(i, e){' +
    'if(e && e.target.tagName.toLowerCase() === "button") return;' +
    'var r=document.getElementById("details-"+i);' +
    'if(r)r.classList.toggle("hidden");' +
  '}' +
  'function filterTable(){' +
    'var q=document.getElementById("search").value.toLowerCase();' +
    'document.querySelectorAll(".student-row").forEach((row,i)=>{' +
      'var t=row.textContent.toLowerCase();' +
      'var d=document.getElementById("details-"+i);' +
      'if(t.includes(q)){row.style.display="";}else{row.style.display="none";if(d)d.classList.add("hidden");}' +
    '})' +
  '}' +
  'function printStudent(i){' +
    'var row=document.getElementById("details-"+i);' +
    'if(!row) return;' +
    'var content=row.querySelector("td").innerHTML;' +
    'var printWin=window.open("","_blank","width=900,height=700");' +
    'printWin.document.write("<html><head><title>Print Report</title><style>");' +
    'printWin.document.write("body{font-family:sans-serif;color:#000;padding:2rem;} .details-header{border-bottom:2px solid #000;margin-bottom:2rem;padding-bottom:1rem;} .details-header h2{margin:0;color:#000;} .print-btn{display:none;}");' +
    'printWin.document.write(".term-section{margin-bottom:3rem;} .term-title{font-size:1.2rem;font-weight:bold;margin-bottom:1rem;text-transform:uppercase;}");' +
    'printWin.document.write(".meta-pills{display:flex;flex-wrap:wrap;gap:15px;margin-bottom:1.5rem;} .pill{background:#f8f9fa;border:1px solid #dee2e6;padding:8px 12px;border-radius:4px;font-size:0.9rem;}");' +
    'printWin.document.write("table{width:100%;border-collapse:collapse;} th,td{border:1px solid #000;padding:8px 12px;text-align:left;font-size:0.9rem;} th{background:#e9ecef;}");' +
    'printWin.document.write("</style></head><body>");' +
    'printWin.document.write(content);' +
    'printWin.document.write("</body></html>");' +
    'printWin.document.close();' +
    'printWin.focus();' +
    'setTimeout(function(){printWin.print();printWin.close();}, 500);' +
  '}' +
'</script></body></html>';

    const blob = new Blob([htmlContent], { type: "text/html" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = 'olag_exam_records_' + START + '-' + END + '.html';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  generateHTMLReport();
  console.log("Report downloaded successfully.");
  window.__scraperResultsFiltered = activeRecords;
})();