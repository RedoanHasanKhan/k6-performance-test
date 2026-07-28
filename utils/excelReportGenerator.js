import fs from 'fs';
import path from 'path';
import XLSX from 'xlsx';

const jsonFile = process.argv[2];
const excelFile = process.argv[3];

if (!jsonFile || !excelFile) {
    console.error('Usage: node utils/excelReportGenerator.js <json-file> <excel-file>');
    process.exit(1);
}

const outputDir = path.dirname(excelFile);
if (outputDir && outputDir !== '.' && !fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
}

const data = JSON.parse(fs.readFileSync(jsonFile, 'utf8'));
const metrics = data.metrics || {};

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

function getStatus() {
    const thresholdBreaches = [];
    let hasDefinedThresholds = false;

    Object.entries(metrics).forEach(([metricName, metricObj]) => {
        if (metricObj && metricObj.thresholds) {
            hasDefinedThresholds = true;
            Object.entries(metricObj.thresholds).forEach(([thresholdExpr, result]) => {
                const passed = evaluateThreshold(metricObj, thresholdExpr, result);
                if (!passed) {
                    thresholdBreaches.push(`${metricName}: ${thresholdExpr}`);
                }
            });
        }
    });

    if (!hasDefinedThresholds) {
        const failRate = Number(pick(metrics.http_req_failed || {}, 'rate')) || 0;
        return {
            status: failRate <= 0.01 ? 'PASS' : 'FAIL',
            thresholdBreaches
        };
    }

    return {
        status: thresholdBreaches.length === 0 ? 'PASS' : 'FAIL',
        thresholdBreaches
    };
}

const statusSummary = getStatus();
const totalRequests = Number(pick(metrics.http_reqs || {}, 'count')) || 0;
const failedRequests = Number(pick(metrics.http_req_failed || {}, 'fails')) || 0;
const failRate = Number(pick(metrics.http_req_failed || {}, 'rate')) || 0;
const avgResponse = Number(pick(metrics.http_req_duration || {}, 'avg')) || 0;
const p95Response = Number(pick(metrics.http_req_duration || {}, 'p(95)')) || 0;
const rps = Number(pick(metrics.http_reqs || {}, 'rate')) || 0;

const thresholdRecords = [];
Object.entries(metrics).forEach(([metricName, metricObj]) => {
    if (metricObj && metricObj.thresholds) {
        Object.entries(metricObj.thresholds).forEach(([thresholdExpr, result]) => {
            const parsed = parseThresholdExpression(thresholdExpr);
            const metricValue = parsed ? pick(metricObj, parsed.metricKey) : undefined;
            const passed = evaluateThreshold(metricObj, thresholdExpr, result);
            thresholdRecords.push({
                metricName,
                thresholdExpr,
                status: passed ? 'PASS' : 'FAIL',
                actualValue: metricValue,
                thresholdValue: parsed?.thresholdValue
            });
        });
    }
});

const summaryData = [
    ['Section', 'Value'],
    ['Test File', jsonFile],
    ['Overall Status', statusSummary.status],
    ['Total HTTP Requests', totalRequests],
    ['Failed Requests', failedRequests],
    ['Failure Rate', `${(failRate * 100).toFixed(2)}%`],
    ['Average Response Time', `${avgResponse.toFixed(2)} ms`],
    ['Min Response Time', `${Number(pick(metrics.http_req_duration || {}, 'min'))?.toFixed(2) ?? 'N/A'} ms`],
    ['Median Response Time', `${Number(pick(metrics.http_req_duration || {}, 'med'))?.toFixed(2) ?? 'N/A'} ms`],
    ['Max Response Time', `${Number(pick(metrics.http_req_duration || {}, 'max'))?.toFixed(2) ?? 'N/A'} ms`],
    ['P90 Response Time', `${Number(pick(metrics.http_req_duration || {}, 'p(90)'))?.toFixed(2) ?? 'N/A'} ms`],
    ['P95 Response Time', `${p95Response.toFixed(2)} ms`],
    ['Requests Per Second', `${rps.toFixed(2)}`],
    ['Virtual Users', metrics.vus_max?.value ?? 'N/A'],
    ['Iterations', metrics.iterations?.count ?? 'N/A'],
    ['Data Received', `${metrics.data_received?.count ?? 'N/A'} bytes`],
    ['Data Sent', `${metrics.data_sent?.count ?? 'N/A'} bytes`],
    ['Threshold Breaches', statusSummary.thresholdBreaches.join(' | ') || 'None'],
    ['Threshold Records', thresholdRecords.map(record => `${record.metricName}: ${record.thresholdExpr} (${record.status}, value=${record.actualValue ?? 'N/A'}, limit=${record.thresholdValue ?? 'N/A'})`).join(' | ') || 'None']
];

const httpMetricsData = [
    ['Metric', 'Value'],
    ['Total Requests', totalRequests],
    ['Failed Requests', failedRequests],
    ['Failure Rate', `${(failRate * 100).toFixed(2)}%`],
    ['Average Response Time', `${avgResponse.toFixed(2)} ms`],
    ['Min Response Time', `${Number(pick(metrics.http_req_duration || {}, 'min'))?.toFixed(2) ?? 'N/A'} ms`],
    ['Median Response Time', `${Number(pick(metrics.http_req_duration || {}, 'med'))?.toFixed(2) ?? 'N/A'} ms`],
    ['Max Response Time', `${Number(pick(metrics.http_req_duration || {}, 'max'))?.toFixed(2) ?? 'N/A'} ms`],
    ['P90 Response Time', `${Number(pick(metrics.http_req_duration || {}, 'p(90)'))?.toFixed(2) ?? 'N/A'} ms`],
    ['P95 Response Time', `${p95Response.toFixed(2)} ms`],
    ['Requests Per Second', `${rps.toFixed(2)}`],
];

const executionData = [
    ['Metric', 'Value'],
    ['Iterations', metrics.iterations?.count ?? 'N/A'],
    ['Iteration Rate', metrics.iterations?.rate?.toFixed(4) ?? 'N/A'],
    ['Max VUs', metrics.vus_max?.value ?? 'N/A'],
    ['Data Received', `${metrics.data_received?.count ?? 'N/A'} bytes`],
    ['Data Sent', `${metrics.data_sent?.count ?? 'N/A'} bytes`],
    ['Threshold Breaches', statusSummary.thresholdBreaches.join(' | ') || 'None'],
];

const workbook = XLSX.utils.book_new();
const summarySheet = XLSX.utils.aoa_to_sheet(summaryData);
const httpSheet = XLSX.utils.aoa_to_sheet(httpMetricsData);
const executionSheet = XLSX.utils.aoa_to_sheet(executionData);

const headerStyle = {
    font: { bold: true, color: { rgb: 'FFFFFFFF' } },
    fill: { fgColor: { rgb: 'FF1F4E78' } },
    alignment: { horizontal: 'center' }
};

function applyHeaderStyle(sheet) {
    const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
    for (let col = range.s.c; col <= range.e.c; col += 1) {
        const cellRef = XLSX.utils.encode_cell({ r: 0, c: col });
        if (sheet[cellRef]) {
            sheet[cellRef].s = headerStyle;
        }
    }
}

applyHeaderStyle(summarySheet);
applyHeaderStyle(httpSheet);
applyHeaderStyle(executionSheet);

XLSX.utils.book_append_sheet(workbook, summarySheet, 'Test Summary');
XLSX.utils.book_append_sheet(workbook, httpSheet, 'HTTP Metrics');
XLSX.utils.book_append_sheet(workbook, executionSheet, 'Execution Metrics');

XLSX.writeFile(workbook, excelFile);
console.log(`Excel report generated successfully: ${excelFile}`);
console.log(`Overall status: ${statusSummary.status}`);