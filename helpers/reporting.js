/**
 * Build a timestamped ISO string safe for filenames (no colons).
 * @returns {string}
 */
function getTimestamp() {
    const d = new Date();
    // ISO format but with colons replaced by hyphens for filesystem safety
    return d.toISOString().replace(/:/g, '-');
}

/**
 * Safely read a metric value from the k6 summary data object.
 * Uses optional chaining and returns "N/A" if the value is undefined.
 *
 * k6 summary data structure:
 *   data.metrics.<metricName>.values.<field>  (for trend/counter metrics)
 *   data.metrics.<metricName>.value           (for gauge metrics)
 *
 * @param {object} data - The k6 summary data object.
 * @param {string} metricName - The metric name (e.g. "http_reqs").
 * @param {string} field - The field to read (e.g. "total", "avg", "p(95)").
 * @returns {string|number} The metric value or "N/A".
 */
function safeMetric(data, metricName, field) {
    try {
        // Try trend/counter style: data.metrics.<name>.values.<field>
        const valuesObj = data?.metrics?.[metricName]?.values;
        if (valuesObj && valuesObj[field] !== undefined && valuesObj[field] !== null) {
            return valuesObj[field];
        }
        // Try gauge style: data.metrics.<name>.value
        const gaugeValue = data?.metrics?.[metricName]?.value;
        if (gaugeValue !== undefined && gaugeValue !== null) {
            return gaugeValue;
        }
        return 'N/A';
    } catch (e) {
        return 'N/A';
    }
}

/**
 * Format a number nicely: round to 2 decimal places if it's a number,
 * otherwise return the raw value.
 * @param {*} value
 * @returns {string}
 */
function fmt(value) {
    if (typeof value === 'number') {
        if (Number.isInteger(value)) return value.toString();
        return value.toFixed(2);
    }
    return String(value);
}

/**
 * Format a duration in milliseconds to a human-readable string (e.g. "1.23s").
 * @param {*} value
 * @returns {string}
 */
function fmtDuration(value) {
    if (typeof value === 'number') {
        if (value >= 1000) {
            return (value / 1000).toFixed(2) + 's';
        }
        return value.toFixed(2) + 'ms';
    }
    return String(value);
}

/**
 * Generate a CSV summary string from k6 summary data.
 *
 * @param {object} data - The k6 summary data object.
 * @returns {string} CSV-formatted string.
 */
function buildCsv(data) {
    const rows = [
        ['metric', 'value'],
        ['vus_max', safeMetric(data, 'vus_max', 'value')],
        ['iterations', safeMetric(data, 'iterations', 'count')],
        ['http_reqs_total', safeMetric(data, 'http_reqs', 'count')],
        ['http_req_duration_avg', safeMetric(data, 'http_req_duration', 'avg')],
        ['http_req_duration_p95', safeMetric(data, 'http_req_duration', 'p(95)')],
        ['http_req_duration_max', safeMetric(data, 'http_req_duration', 'max')],
        ['http_req_failed_rate', safeMetric(data, 'http_req_failed', 'rate')],
        ['checks_passed', safeMetric(data, 'checks', 'passes')],
        ['checks_failed', safeMetric(data, 'checks', 'fails')],
    ];

    return rows.map((row) => row.map((cell) => `"${cell}"`).join(',')).join('\n');
}

/**
 * Generate a raw JSON dump string from k6 summary data.
 *
 * @param {object} data - The k6 summary data object.
 * @returns {string} JSON-formatted string.
 */
function buildJson(data) {
    return JSON.stringify(data, null, 2);
}

/**
 * Escape HTML special characters for safe embedding in HTML.
 * @param {string} str
 * @returns {string}
 */
function esc(str) {
    return String(str)
        .replace(/&/g, '\x26amp;')
        .replace(/</g, '\x26lt;')
        .replace(/>/g, '\x26gt;')
        .replace(/"/g, '\x26quot;')
        .replace(/'/g, '\x26#039;');
}

/**
 * Generate a self-contained HTML report from k6 summary data.
 *
 * The HTML page includes a clean table of summary metrics plus a
 * detailed section per-metric, styled with inline CSS.
 *
 * @param {object} data - The k6 summary data object.
 * @param {string} testType - The test type label (e.g. "smoke", "load", "stress").
 * @returns {string} Complete HTML document string.
 */
function buildHtml(data, testType) {
    const timestamp = getTimestamp();
    const runDuration = data?.state?.testRunDurationMs;

    // --- Summary metrics table rows ---
    const metrics = [
        ['Max VUs', fmt(safeMetric(data, 'vus_max', 'value'))],
        ['Iterations', fmt(safeMetric(data, 'iterations', 'count'))],
        ['Total HTTP Requests', fmt(safeMetric(data, 'http_reqs', 'count'))],
        ['Avg Duration', fmtDuration(safeMetric(data, 'http_req_duration', 'avg'))],
        ['p(95) Duration', fmtDuration(safeMetric(data, 'http_req_duration', 'p(95)'))],
        ['Max Duration', fmtDuration(safeMetric(data, 'http_req_duration', 'max'))],
        ['Failure Rate', fmt(safeMetric(data, 'http_req_failed', 'rate'))],
        ['Checks Passed', fmt(safeMetric(data, 'checks', 'passes'))],
        ['Checks Failed', fmt(safeMetric(data, 'checks', 'fails'))],
    ];

    const summaryRows = metrics
        .map(
            ([label, val]) =>
                `          <tr><td class="label">${esc(label)}</td><td class="value">${esc(val)}</td></tr>`
        )
        .join('\n');

    // --- Detailed metric sections ---
    let detailSections = '';
    const metricKeys = data?.metrics ? Object.keys(data.metrics).sort() : [];
    for (const key of metricKeys) {
        const metric = data.metrics[key];
        const type = metric.type || 'unknown';
        const values = metric.values || {};
        const valueKeys = Object.keys(values);

        let rowsHtml = '';
        for (const vk of valueKeys) {
            const vv = values[vk];
            rowsHtml += `<tr><td class="label">${esc(vk)}</td><td class="value">${esc(fmt(vv))}</td></tr>\n`;
        }

        // Also include gauge-style .value if present
        if (metric.value !== undefined && metric.value !== null) {
            rowsHtml += `<tr><td class="label">value</td><td class="value">${esc(fmt(metric.value))}</td></tr>\n`;
        }

        detailSections += `
        <div class="metric-block">
          <h3>${esc(key)} <span class="type">(${esc(type)})</span></h3>
          <table>
            <thead><tr><th>Field</th><th>Value</th></tr></thead>
            <tbody>
${rowsHtml}          </tbody>
          </table>
        </div>`;
    }

    // --- Test-run metadata ---
    let runDurationStr = 'N/A';
    if (runDuration !== undefined && runDuration !== null) {
        runDurationStr = (runDuration / 1000).toFixed(1) + 's';
    }

    // Ensure percentage-style failure rate is displayed clearly
    let failureRateVal = safeMetric(data, 'http_req_failed', 'rate');
    if (typeof failureRateVal === 'number') {
        failureRateVal = (failureRateVal * 100).toFixed(1) + '%';
    }

    return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>k6 Report — ${esc(testType)}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif; background: #f4f5f7; color: #172b4d; padding: 24px; }
    .container { max-width: 960px; margin: 0 auto; }
    h1 { font-size: 1.6rem; margin-bottom: 4px; }
    .subtitle { color: #5e6c84; font-size: 0.9rem; margin-bottom: 24px; }
    .card { background: #fff; border-radius: 8px; box-shadow: 0 1px 2px rgba(0,0,0,0.08); padding: 20px; margin-bottom: 20px; }
    h2 { font-size: 1.15rem; margin-bottom: 12px; color: #0747a6; }
    table { width: 100%; border-collapse: collapse; }
    th, td { text-align: left; padding: 8px 12px; border-bottom: 1px solid #dfe1e6; font-size: 0.9rem; }
    th { background: #f4f5f7; font-weight: 600; color: #344563; }
    td.label { font-weight: 500; width: 50%; }
    td.value { font-family: "SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace; text-align: right; }
    .metric-block { margin-bottom: 16px; padding-bottom: 16px; border-bottom: 1px solid #ebecf0; }
    .metric-block:last-child { border-bottom: none; margin-bottom: 0; padding-bottom: 0; }
    .metric-block h3 { font-size: 0.95rem; margin-bottom: 6px; color: #172b4d; }
    .type { font-weight: 400; color: #5e6c84; font-size: 0.8rem; }
    .badge { display: inline-block; padding: 2px 10px; border-radius: 12px; font-size: 0.8rem; font-weight: 600; background: #dfe1e6; }
    .badge.pass { background: #e3fcef; color: #006644; }
    .badge.fail { background: #ffebe6; color: #bf2600; }
    .meta { display: flex; gap: 16px; flex-wrap: wrap; margin-bottom: 16px; }
    .meta-item { background: #f4f5f7; border-radius: 6px; padding: 8px 14px; font-size: 0.85rem; }
    .meta-item strong { display: block; font-size: 1.1rem; color: #172b4d; }
    .meta-item span { color: #5e6c84; }
  </style>
</head>
<body>
  <div class="container">
    <h1>k6 Load Test Report — ${esc(testType)}</h1>
    <p class="subtitle">Generated: ${esc(timestamp)}</p>

    <div class="meta">
      <div class="meta-item"><strong>${esc(runDurationStr)}</strong><span>Run Duration</span></div>
      <div class="meta-item"><strong>${esc(fmt(safeMetric(data, 'vus_max', 'value')))}</strong><span>Max VUs</span></div>
      <div class="meta-item"><strong>${esc(fmt(safeMetric(data, 'iterations', 'count')))}</strong><span>Iterations</span></div>
      <div class="meta-item"><strong>${esc(fmt(safeMetric(data, 'http_reqs', 'count')))}</strong><span>HTTP Requests</span></div>
      <div class="meta-item"><strong>${esc(failureRateVal)}</strong><span>Failure Rate</span></div>
    </div>

    <div class="card">
      <h2>Summary Metrics</h2>
      <table>
        <thead><tr><th>Metric</th><th>Value</th></tr></thead>
        <tbody>
${summaryRows}
        </tbody>
      </table>
    </div>

    <div class="card">
      <h2>All Metrics — Detailed View</h2>
${detailSections}
    </div>
  </div>
</body>
</html>`;
}

/**
 * Handle k6 summary output: write a CSV summary, a raw JSON dump,
 * and an HTML report.
 *
 * Filenames are timestamped:
 *   - reports/report_<testType>_<ISO-timestamp>.csv
 *   - reports/report_<testType>_<ISO-timestamp>.json
 *   - reports/report_<testType>_<ISO-timestamp>.html
 *
 * Files are never overwritten (timestamp ensures uniqueness).
 *
 * @param {object} data - The k6 summary data object.
 * @param {string} testType - The test type label (e.g. "smoke", "load", "stress").
 * @returns {object} An object mapping filenames to their content, as expected by k6's handleSummary.
 */
export function handleSummary(data, testType) {
    const timestamp = getTimestamp();
    const csvContent = buildCsv(data);
    const jsonContent = buildJson(data);
    const htmlContent = buildHtml(data, testType);

    const csvFilename = `reports/report_${testType}_${timestamp}.csv`;
    const jsonFilename = `reports/report_${testType}_${timestamp}.json`;
    const htmlFilename = `reports/report_${testType}_${timestamp}.html`;

    return {
        [csvFilename]: csvContent,
        [jsonFilename]: jsonContent,
        [htmlFilename]: htmlContent,
    };
}