import fs from 'fs';
import path from 'path';

// ==========================================
// Othoba Website - Master Performance Report
// Professional HTML Report Generator
// ==========================================

const reportsDir = 'reports';

if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
}

const args = process.argv.slice(2);
const outputFile = args[args.length - 1] || 'reports/othoba-master-performance-report.html';
const jsonFiles = args.slice(0, -1);

const outputDir = path.dirname(outputFile);
if (outputDir && outputDir !== '.' && !fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

const FALLBACK_MAX_FAIL_RATE = 0.01;

// ==========================================
// Test Definitions
// ==========================================

const testDefinitions = [
    {
        name: 'Load Test',
        keyword: 'load',
        description:
            'Validates system performance under expected concurrent user load.'
    },
    {
        name: 'Stress Test',
        keyword: 'stress',
        description:
            'Evaluates system behaviour when load is gradually increased beyond normal capacity.'
    },
    {
        name: 'Spike Test',
        keyword: 'spike',
        description:
            'Validates system response to sudden and extreme increases in traffic.'
    },
    {
        name: 'Soak Test',
        keyword: 'soak',
        description:
            'Evaluates system stability and performance over an extended period.'
    }
];

// ==========================================
// Helper: safely pull a value whether it lives
// at metric.xxx or metric.values.xxx
// (different k6 versions / export modes differ)
// ==========================================

function pick(metricObj, key) {
    if (!metricObj) return undefined;
    if (metricObj[key] !== undefined) return metricObj[key];
    if (metricObj.values && metricObj.values[key] !== undefined) {
        return metricObj.values[key];
    }
    if (key === 'rate' && metricObj.value !== undefined) {
        return metricObj.value;
    }
    if (key === 'value' && metricObj.rate !== undefined) {
        return metricObj.rate;
    }
    return undefined;
}

function parseThresholdExpression(thresholdExpr) {
    if (!thresholdExpr || typeof thresholdExpr !== 'string') {
        return null;
    }

    const match = thresholdExpr.match(/^(.+?)(<=|>=|<|>|==)([0-9.]+)$/);
    if (!match) {
        return null;
    }

    const [, metricKey, operator, thresholdValueRaw] = match;
    return {
        metricKey: metricKey.trim(),
        operator,
        thresholdValue: Number(thresholdValueRaw)
    };
}

function evaluateThreshold(metricObj, thresholdExpr, rawResult) {
    if (rawResult === true || rawResult?.ok === true || rawResult?.passed === true) {
        return true;
    }

    const parsed = parseThresholdExpression(thresholdExpr);
    if (!parsed) {
        return rawResult === true || rawResult?.ok === true || rawResult?.passed === true;
    }

    let metricValue = pick(metricObj, parsed.metricKey);
    if (metricValue === undefined && metricObj && metricObj.value !== undefined) {
        metricValue = metricObj.value;
    }

    if (metricValue === undefined || Number.isNaN(parsed.thresholdValue)) {
        return rawResult === true || rawResult?.ok === true || rawResult?.passed === true;
    }

    const value = Number(metricValue);
    switch (parsed.operator) {
        case '<': return value < parsed.thresholdValue;
        case '<=': return value <= parsed.thresholdValue;
        case '>': return value > parsed.thresholdValue;
        case '>=': return value >= parsed.thresholdValue;
        case '==': return value === parsed.thresholdValue;
        default: return rawResult === true || rawResult?.ok === true || rawResult?.passed === true;
    }
}

function buildThresholdRecords(metricObj, metricName) {
    if (!metricObj || !metricObj.thresholds) {
        return [];
    }

    return Object.entries(metricObj.thresholds).map(([thresholdExpr, rawResult]) => {
        const parsed = parseThresholdExpression(thresholdExpr);
        const metricValue = parsed ? pick(metricObj, parsed.metricKey) : undefined;
        const passed = evaluateThreshold(metricObj, thresholdExpr, rawResult);

        return {
            metricName,
            thresholdExpr,
            rawResult,
            actualValue: metricValue,
            thresholdValue: parsed?.thresholdValue,
            operator: parsed?.operator,
            passed,
            status: passed ? 'PASS' : 'FAIL'
        };
    });
}

// ==========================================
// Helper: Read JSON Report
// ==========================================

function readReport(file) {
    if (!file || !fs.existsSync(file)) {
        return {
            available: false,
            totalRequests: 0,
            failedRequests: 0,
            failRate: 0,
            avgResponse: 0,
            p95Response: 0,
            rps: 0,
            status: 'NOT RUN',
            thresholdBreaches: [],
            maxVUs: 'N/A',
            iterations: 0,
            dataReceived: 0,
            dataSent: 0,
            minResponse: 0,
            medianResponse: 0,
            maxResponse: 0,
            p90Response: 0,
        };
    }

    try {
        const data = JSON.parse(fs.readFileSync(file, 'utf8'));
        const metrics = data.metrics || {};
        const httpReqs = metrics.http_reqs || {};
        const httpReqFailed = metrics.http_req_failed || {};
        const httpReqDuration = metrics.http_req_duration || {};

        const totalRequests = Number(pick(httpReqs, 'count')) || 0;

        // ------------------------------------------------------------
        // FIX: http_req_failed is a k6 "rate" metric. Its values.passes /
        // values.fails describe whether the RATE CHECK was true/false on
        // each sample, NOT whether the underlying HTTP request succeeded.
        //   - "passes" = count of samples where the check was TRUE,
        //                i.e. the request WAS considered failed.
        //   - "fails"  = count of samples where the check was FALSE,
        //                i.e. the request succeeded.
        // The previous code read `fails` and treated it as the failed
        // request count, which is inverted. When the real failure rate
        // was 0%, `fails` equalled the FULL total request count, making
        // every report show "374/374 failed (0.00%)" style contradictions.
        // The `rate` field itself is reliable, so we derive the failed
        // request count from it directly instead of trusting passes/fails.
        // ------------------------------------------------------------
        const failRateFromData = pick(httpReqFailed, 'rate');
        const failRate = failRateFromData !== undefined ? Number(failRateFromData) : 0;
        const failedRequests = Math.round(failRate * totalRequests);

        const avgResponse = Number(pick(httpReqDuration, 'avg')) || 0;
        const p95Response = Number(pick(httpReqDuration, 'p(95)')) || 0;
        const p90Response = Number(pick(httpReqDuration, 'p(90)')) || 0;
        const minResponse = Number(pick(httpReqDuration, 'min')) || 0;
        const medianResponse = Number(pick(httpReqDuration, 'med')) || 0;
        const maxResponse = Number(pick(httpReqDuration, 'max')) || 0;
        const rps = Number(pick(httpReqs, 'rate')) || 0;
        const maxVUs = metrics.vus_max?.value ?? 'N/A';
        const iterations = Number(metrics.iterations?.count || 0);
        const dataReceived = Number(metrics.data_received?.count || 0);
        const dataSent = Number(metrics.data_sent?.count || 0);

        const thresholdRecords = [];
        let hasDefinedThresholds = false;

        Object.entries(metrics).forEach(([metricName, metricObj]) => {
            if (metricObj && metricObj.thresholds) {
                hasDefinedThresholds = true;
                thresholdRecords.push(...buildThresholdRecords(metricObj, metricName));
            }
        });

        const thresholdBreaches = thresholdRecords
            .filter(record => !record.passed)
            .map(record => `${record.metricName}: ${record.thresholdExpr}`);

        let status;
        if (hasDefinedThresholds) {
            status = thresholdBreaches.length === 0 ? 'PASS' : 'FAILED';
        } else {
            // No thresholds were defined in the k6 script itself, so we fall
            // back to a default failure-rate check. Record it as a proper
            // threshold entry too, so it's counted consistently in both the
            // per-test breach list and the master report's aggregated
            // threshold pass/fail totals.
            const fallbackPassed = failRate <= FALLBACK_MAX_FAIL_RATE;
            status = fallbackPassed ? 'PASS' : 'FAILED';
            thresholdRecords.push({
                metricName: 'http_req_failed (fallback)',
                thresholdExpr: `rate<=${FALLBACK_MAX_FAIL_RATE}`,
                rawResult: fallbackPassed,
                actualValue: failRate,
                thresholdValue: FALLBACK_MAX_FAIL_RATE,
                operator: '<=',
                passed: fallbackPassed,
                status: fallbackPassed ? 'PASS' : 'FAIL'
            });
            if (!fallbackPassed) {
                thresholdBreaches.push(`failure rate ${(failRate * 100).toFixed(2)}% exceeded fallback limit of ${(FALLBACK_MAX_FAIL_RATE * 100)}%`);
            }
        }

        return {
            available: true,
            totalRequests,
            failedRequests,
            failRate,
            avgResponse,
            p95Response,
            rps,
            status,
            thresholdBreaches,
            thresholdRecords,
            maxVUs,
            iterations,
            dataReceived,
            dataSent,
            minResponse,
            medianResponse,
            maxResponse,
            p90Response,
        };
    } catch (error) {
        console.log(`Could not read report: ${file} -> ${error.message}`);
        return {
            available: false,
            totalRequests: 0,
            failedRequests: 0,
            failRate: 0,
            avgResponse: 0,
            p95Response: 0,
            rps: 0,
            status: 'NOT RUN',
            thresholdBreaches: [],
            maxVUs: 'N/A',
            iterations: 0,
            dataReceived: 0,
            dataSent: 0,
            minResponse: 0,
            medianResponse: 0,
            maxResponse: 0,
            p90Response: 0,
        };
    }
}

// ==========================================
// Match JSON files with Test Type
// ==========================================

function findTestFile(keyword) {
    const matchingFile = jsonFiles.find(file =>
        file.toLowerCase().includes(keyword)
    );
    return matchingFile || null;
}

// ==========================================
// Build Results
// ==========================================

const isSingleReport = jsonFiles.length === 1;

const results = isSingleReport
    ? [
        {
            name: 'Performance Test',
            keyword: 'single',
            description: 'Single k6 test summary report.',
            file: jsonFiles[0],
            result: readReport(jsonFiles[0])
        }
    ]
    : testDefinitions.map(test => {
        const file = findTestFile(test.keyword);
        return {
            ...test,
            file,
            result: readReport(file)
        };
    });

// ==========================================
// Overall Summary
// ==========================================

const totalRequests = results.reduce((sum, t) => sum + t.result.totalRequests, 0);
const totalFailedRequests = results.reduce((sum, t) => sum + t.result.failedRequests, 0);
const completedTests = results.filter(t => t.result.available).length;
const passedTests = results.filter(t => t.result.status === 'PASS').length;
const failedTests = results.filter(t => t.result.status === 'FAILED').length;
const totalExpectedTests = isSingleReport ? 1 : 4;
const overallStatus = completedTests === totalExpectedTests && failedTests === 0 ? 'PASSED' : 'FAILED';
const passRatePercent = completedTests > 0 ? Math.round((passedTests / totalExpectedTests) * 100) : 0;

// Aggregated threshold stats across every test's readReport() result.
// Each result carries thresholdRecords (from buildThresholdRecords / the
// fallback fail-rate check), so we flatten and count pass/fail globally.
const allThresholdRecords = results.flatMap(t => t.result.thresholdRecords || []);
const totalThresholds = allThresholdRecords.length;
const passedThresholds = allThresholdRecords.filter(r => r.passed).length;
const failedThresholds = totalThresholds - passedThresholds;

// ==========================================
// Generate Individual Test Cards
// ==========================================

const testCards = results.map(test => {
    const r = test.result;

    let statusClass = 'not-run';
    if (r.status === 'PASS') statusClass = 'pass';
    else if (r.status === 'FAILED') statusClass = 'fail';

    const thresholdItems = (r.thresholdRecords || []).map(record => {
        const actualValue = record.actualValue !== undefined ? Number(record.actualValue).toFixed(4) : 'N/A';
        const limitValue = record.thresholdValue !== undefined ? record.thresholdValue : 'N/A';
        return `<li><strong>${record.metricName}</strong> ${record.thresholdExpr} — <span class="${record.passed ? 'pass' : 'fail'}">${record.status}</span> (value: ${actualValue}, limit: ${limitValue})</li>`;
    }).join('');

    const breachList = thresholdItems
        ? `<div class="breach-box"><strong>Threshold details:</strong><ul>${thresholdItems}</ul></div>`
        : '<div class="breach-box"><strong>No threshold data recorded.</strong></div>';

    return `
    <div class="test-card">
        <div class="test-card-header">
            <div>
                <h2>${test.name}</h2>
                <small>${test.file ? test.file : 'Report not available'}</small>
            </div>
            <span class="status ${statusClass}">${r.status}</span>
        </div>

        <p class="description">${test.description}</p>

        <div class="metrics">
            <div class="metric"><span>Total Requests</span><strong>${r.totalRequests.toLocaleString()}</strong></div>
            <div class="metric ${r.failedRequests > 0 ? 'metric-warn' : ''}"><span>Failed Requests</span><strong>${r.failedRequests.toLocaleString()} <small>(${(r.failRate * 100).toFixed(2)}%)</small></strong></div>
            <div class="metric"><span>Avg Response</span><strong>${r.avgResponse.toFixed(2)} ms</strong></div>
            <div class="metric"><span>P95 Response</span><strong>${r.p95Response.toFixed(2)} ms</strong></div>
            <div class="metric"><span>Requests / Second</span><strong>${r.rps.toFixed(2)}</strong></div>
            <div class="metric"><span>Min Response</span><strong>${r.minResponse.toFixed(2)} ms</strong></div>
            <div class="metric"><span>Median Response</span><strong>${r.medianResponse.toFixed(2)} ms</strong></div>
            <div class="metric"><span>Max Response</span><strong>${r.maxResponse.toFixed(2)} ms</strong></div>
            <div class="metric"><span>P90 Response</span><strong>${r.p90Response.toFixed(2)} ms</strong></div>
            <div class="metric"><span>Max VUs / Iterations</span><strong>${r.maxVUs} / ${r.iterations}</strong></div>
        </div>

        ${breachList}
    </div>
    `;
}).join('');

// ==========================================
// Generate HTML
// ==========================================

const html = `
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>Othoba Website - Performance Test Report</title>
<style>
* { box-sizing: border-box; }

body {
    margin: 0;
    padding: 40px;
    font-family: 'Segoe UI', Arial, sans-serif;
    background: #f3f6fa;
    color: #172033;
}

.container { max-width: 1400px; margin: auto; }

/* HEADER */
.header {
    background: linear-gradient(135deg, #172033, #263854);
    color: white;
    padding: 45px;
    border-radius: 16px;
    margin-bottom: 25px;
    position: relative;
    overflow: hidden;
}
.header::after {
    content: '';
    position: absolute;
    top: -60px;
    right: -60px;
    width: 220px;
    height: 220px;
    background: rgba(255,255,255,0.05);
    border-radius: 50%;
}
.header h1 { margin: 0 0 10px; font-size: 34px; }
.header p { margin: 8px 0; color: #d7e2f0; font-size: 16px; }

/* OVERALL RESULT */
.overall {
    padding: 28px;
    border-radius: 14px;
    margin-bottom: 25px;
    background: ${overallStatus === 'PASSED' ? '#dff7e8' : '#ffe1e1'};
    border-left: 6px solid ${overallStatus === 'PASSED' ? '#16a34a' : '#dc2626'};
}
.overall h2 { margin: 0 0 10px; color: ${overallStatus === 'PASSED' ? '#15803d' : '#dc2626'}; }
.overall p { margin: 4px 0; }

.progress-track {
    margin-top: 16px;
    background: rgba(0,0,0,0.08);
    border-radius: 10px;
    height: 14px;
    overflow: hidden;
}
.progress-fill {
    height: 100%;
    width: ${passRatePercent}%;
    background: ${overallStatus === 'PASSED' ? '#16a34a' : '#dc2626'};
    border-radius: 10px;
    transition: width 0.3s ease;
}

/* SUMMARY */
.summary-grid {
    display: grid;
    grid-template-columns: repeat(4, 1fr);
    gap: 20px;
    margin-bottom: 30px;
}
.summary-card {
    background: white;
    padding: 25px;
    border-radius: 14px;
    box-shadow: 0 3px 12px rgba(0,0,0,0.08);
    text-align: center;
}
.summary-card strong { display: block; font-size: 30px; margin-bottom: 8px; }
.summary-card span { color: #64748b; }

/* THRESHOLD SUMMARY (all tests) */
.threshold-summary {
    background: white;
    padding: 30px;
    border-radius: 16px;
    margin-bottom: 25px;
    box-shadow: 0 3px 12px rgba(0,0,0,0.08);
}
.threshold-summary h2 { margin: 0 0 20px; }
.threshold-summary-grid {
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 15px;
    margin-bottom: 20px;
}
.ts-item {
    background: #f8fafc;
    padding: 18px;
    border-radius: 10px;
    text-align: center;
}
.ts-item span { display: block; color: #64748b; font-size: 13px; margin-bottom: 8px; }
.ts-item strong { font-size: 24px; }
.ts-pass strong { color: #15803d; }
.ts-fail strong { color: #dc2626; }
.threshold-table {
    width: 100%;
    border-collapse: collapse;
    font-size: 14px;
}
.threshold-table th, .threshold-table td {
    text-align: left;
    padding: 10px 12px;
    border-bottom: 1px solid #e5e7eb;
}
.threshold-table th { color: #64748b; font-weight: 600; background: #f8fafc; }
.threshold-table td .pass { color: #15803d; font-weight: bold; }
.threshold-table td .fail { color: #dc2626; font-weight: bold; }
.no-thresholds { color: #64748b; }

/* TEST CARD */
.test-card {
    background: white;
    padding: 30px;
    border-radius: 16px;
    margin-bottom: 25px;
    box-shadow: 0 3px 12px rgba(0,0,0,0.08);
}
.test-card-header {
    display: flex;
    justify-content: space-between;
    align-items: center;
    border-bottom: 1px solid #e5e7eb;
    padding-bottom: 15px;
    margin-bottom: 15px;
}
.test-card-header h2 { margin: 0 0 5px; }
.test-card-header small { color: #94a3b8; }
.description { color: #64748b; margin-bottom: 25px; }

/* STATUS BADGE */
.status { padding: 8px 18px; border-radius: 20px; font-weight: bold; font-size: 13px; white-space: nowrap; }
.status.pass { background: #dcfce7; color: #15803d; }
.status.fail { background: #fee2e2; color: #dc2626; }
.status.not-run { background: #e5e7eb; color: #64748b; }

/* METRICS */
.metrics {
    display: grid;
    grid-template-columns: repeat(5, 1fr);
    gap: 15px;
}
.metric {
    background: #f8fafc;
    padding: 20px;
    border-radius: 10px;
    text-align: center;
}
.metric-warn { background: #fff7ed; }
.metric-warn strong { color: #c2410c; }
.metric span { display: block; color: #64748b; font-size: 13px; margin-bottom: 10px; }
.metric strong { font-size: 20px; }
.metric strong small { font-size: 12px; font-weight: normal; color: #94a3b8; }

/* THRESHOLD BREACH BOX */
.breach-box {
    margin-top: 20px;
    background: #fff1f2;
    border: 1px solid #fecdd3;
    border-radius: 10px;
    padding: 16px 20px;
    color: #9f1239;
}
.breach-box ul { margin: 8px 0 0; padding-left: 20px; }
.breach-box li { margin-bottom: 4px; font-size: 14px; }

/* FOOTER */
.footer { text-align: center; margin-top: 40px; color: #64748b; font-size: 13px; }

/* RESPONSIVE */
@media (max-width: 1000px) {
    .summary-grid { grid-template-columns: repeat(2, 1fr); }
    .metrics { grid-template-columns: repeat(2, 1fr); }
}

/* PRINT */
@media print {
    body { background: white; padding: 0; }
    .test-card, .summary-card { box-shadow: none; border: 1px solid #e5e7eb; }
}
</style>
</head>
<body>
<div class="container">

    <div class="header">
        <h1>Othoba Website Performance Test Report</h1>
        <p>Professional k6 Performance Testing Report</p>
        <p>Test Suite: Load | Stress | Spike | Soak</p>
        <p>Generated: ${new Date().toLocaleString()}</p>
    </div>

    <div class="overall">
        <h2>Overall Result: ${overallStatus}</h2>
        <p>${passedTests} of ${totalExpectedTests} performance test${totalExpectedTests > 1 ? 's' : ''} passed successfully.</p>
        <p>${completedTests} of ${totalExpectedTests} performance test${totalExpectedTests > 1 ? 's' : ''} completed.</p>
        <div class="progress-track"><div class="progress-fill"></div></div>
    </div>

    <div class="summary-grid">
        <div class="summary-card">
            <strong>${completedTests}/${totalExpectedTests}</strong>
            <span>Tests Completed</span>
        </div>
        <div class="summary-card">
            <strong>${passedTests}</strong>
            <span>Tests Passed</span>
        </div>
        <div class="summary-card">
            <strong>${failedTests}</strong>
            <span>Tests Failed</span>
        </div>
        <div class="summary-card">
            <strong>${totalRequests.toLocaleString()}</strong>
            <span>Total Requests</span>
        </div>
        <div class="summary-card">
            <strong>${totalFailedRequests.toLocaleString()}</strong>
            <span>Total Failed Requests</span>
        </div>
        <div class="summary-card">
            <strong>${passedThresholds}/${totalThresholds}</strong>
            <span>Thresholds Passed</span>
        </div>
    </div>

    <div class="threshold-summary">
        <h2>Threshold Summary (All Tests)</h2>
        <div class="threshold-summary-grid">
            <div class="ts-item"><span>Total Thresholds</span><strong>${totalThresholds}</strong></div>
            <div class="ts-item ts-pass"><span>Passed</span><strong>${passedThresholds}</strong></div>
            <div class="ts-item ts-fail"><span>Failed</span><strong>${failedThresholds}</strong></div>
        </div>
        ${allThresholdRecords.length ? `<table class="threshold-table">
            <thead><tr><th>Test</th><th>Metric</th><th>Condition</th><th>Actual</th><th>Limit</th><th>Status</th></tr></thead>
            <tbody>
                ${results.flatMap(t => (t.result.thresholdRecords || []).map(r => `
                <tr>
                    <td>${t.name}</td>
                    <td>${r.metricName}</td>
                    <td>${r.thresholdExpr}</td>
                    <td>${r.actualValue !== undefined ? Number(r.actualValue).toFixed(4) : 'N/A'}</td>
                    <td>${r.thresholdValue !== undefined ? r.thresholdValue : 'N/A'}</td>
                    <td><span class="${r.passed ? 'pass' : 'fail'}">${r.status}</span></td>
                </tr>`)).join('')}
            </tbody>
        </table>` : '<p class="no-thresholds">No threshold data recorded across any test.</p>'}
    </div>

    ${testCards}

    <div class="footer">
        Othoba Website | k6 Performance Testing | Load | Stress | Spike | Soak
    </div>

</div>
</body>
</html>
`;

// ==========================================
// Save HTML
// ==========================================

fs.writeFileSync(outputFile, html);

console.log(`Master HTML report generated successfully: ${outputFile}`);
console.log(`Overall status: ${overallStatus} (${passedTests}/${totalExpectedTests} passed)`);
