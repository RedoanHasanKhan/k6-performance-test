import { execSync } from 'child_process';
import fs from 'fs';
import XLSX from 'xlsx';

// ==========================================
// Othoba Website - Performance Test Runner
// ==========================================

const reportsDir = 'reports';

function ensureDirectory(dirPath) {
    if (!fs.existsSync(dirPath)) {
        fs.mkdirSync(dirPath, { recursive: true });
    }
}

if (!fs.existsSync(reportsDir)) {
    fs.mkdirSync(reportsDir, { recursive: true });
}

// ==========================================
// Generate Unique Run ID
// ==========================================

function generateRunId() {

    const now = new Date();

    const timestamp =
        now.getFullYear().toString() +
        String(now.getMonth() + 1).padStart(2, '0') +
        String(now.getDate()).padStart(2, '0') +
        '_' +
        String(now.getHours()).padStart(2, '0') +
        String(now.getMinutes()).padStart(2, '0') +
        String(now.getSeconds()).padStart(2, '0');

    return `run_${timestamp}`;

}

// ==========================================
// Test Configuration
// ==========================================

const allTests = [

    {
        name: 'Load Test',
        key: 'load',
        file: 'tests/loadPerformanceTest.js'
    },

    {
        name: 'Stress Test',
        key: 'stress',
        file: 'tests/stressPerformanceTest.js'
    },

    {
        name: 'Spike Test',
        key: 'spike',
        file: 'tests/spikePerformanceTest.js'
    },

    {
        name: 'Soak Test',
        key: 'soak',
        file: 'tests/soakPerformanceTest.js'
    }

];

// ==========================================
// Run Single Test
// ==========================================

function runTest(test, runFolder) {

    console.log('');
    console.log('========================================');
    console.log(`${test.name}`);
    console.log('========================================');

    const testFolder = `${runFolder}/${test.key}`;
    ensureDirectory(testFolder);

    const jsonFile = `${testFolder}/${test.key}.json`;
    const htmlFile = `${testFolder}/${test.key}-report.html`;
    const excelFile = `${testFolder}/${test.key}-report.xlsx`;

    console.log(`Running: ${test.file}`);
    console.log(`JSON Report: ${jsonFile}`);
    console.log(`HTML Report: ${htmlFile}`);
    console.log(`Excel Report: ${excelFile}`);

    let thresholdFailed = false;

    try {
        execSync(
            `k6 run --quiet --summary-export="${jsonFile}" "${test.file}"`,
            {
                stdio: 'inherit'
            }
        );
    } catch (error) {
        console.log('');
        console.log(`${test.name} completed with threshold warnings.`);
        console.log('Continuing with the next test...');
        thresholdFailed = true;
    }

    if (fs.existsSync(jsonFile)) {
        try {
            execSync(`node utils/htmlReportGenerator.js "${jsonFile}" "${htmlFile}"`, { stdio: 'inherit' });
        } catch (error) {
            console.log(`HTML report generation skipped for ${test.name}`);
        }

        try {
            execSync(`node utils/excelReportGenerator.js "${jsonFile}" "${excelFile}"`, { stdio: 'inherit' });
        } catch (error) {
            console.log(`Excel report generation skipped for ${test.name}`);
        }
    }

    return {
        ...test,
        jsonFile,
        htmlFile,
        excelFile,
        thresholdFailed
    };

}

// ==========================================
// Run All Tests
// ==========================================

function buildMasterExcelReport(completedTests, excelOutput) {
    const rows = [
        ['Test Name', 'Status', 'JSON File', 'Total Requests', 'Failed Requests', 'Failure Rate', 'Avg Response (ms)', 'P95 Response (ms)', 'RPS', 'Threshold Breaches']
    ];

    completedTests.forEach(test => {
        const data = JSON.parse(fs.readFileSync(test.jsonFile, 'utf8'));
        const metrics = data.metrics || {};
        const httpReqs = metrics.http_reqs || {};
        const httpReqFailed = metrics.http_req_failed || {};
        const httpReqDuration = metrics.http_req_duration || {};
        const totalRequests = Number(httpReqs.count || 0);
        const failedRequests = Number(httpReqFailed.fails || 0);
        const failRate = Number(httpReqFailed.rate || 0);
        const avgResponse = Number(httpReqDuration.avg || 0);
        const p95Response = Number(httpReqDuration['p(95)'] || 0);
        const rps = Number(httpReqs.rate || 0);
        const thresholdBreaches = [];

        Object.entries(metrics).forEach(([metricName, metricObj]) => {
            if (metricObj && metricObj.thresholds) {
                Object.entries(metricObj.thresholds).forEach(([thresholdExpr, result]) => {
                    if (result === false || result?.ok === false) {
                        thresholdBreaches.push(`${metricName}: ${thresholdExpr}`);
                    }
                });
            }
        });

        const status = thresholdBreaches.length === 0 ? 'PASS' : 'FAIL';
        rows.push([
            test.name,
            status,
            test.jsonFile,
            totalRequests,
            failedRequests,
            `${(failRate * 100).toFixed(2)}%`,
            `${avgResponse.toFixed(2)}`,
            `${p95Response.toFixed(2)}`,
            `${rps.toFixed(2)}`,
            thresholdBreaches.join(' | ') || 'None'
        ]);
    });

    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.aoa_to_sheet(rows);
    const headerStyle = {
        font: { bold: true, color: { rgb: 'FFFFFFFF' } },
        fill: { fgColor: { rgb: 'FF1F4E78' } }
    };
    const range = XLSX.utils.decode_range(sheet['!ref'] || 'A1');
    for (let col = range.s.c; col <= range.e.c; col += 1) {
        const cell = sheet[XLSX.utils.encode_cell({ r: 0, c: col })];
        if (cell) cell.s = headerStyle;
    }
    XLSX.utils.book_append_sheet(workbook, sheet, 'Performance Summary');
    XLSX.writeFile(workbook, excelOutput);
}

function runAllTests() {
    const runId = generateRunId();
    const runFolder = `${reportsDir}/${runId}`;
    ensureDirectory(runFolder);

    console.log('');

    console.log(
        '========================================'
    );

    console.log(
        'Othoba k6 Performance Test Suite'
    );

    console.log(
        '========================================'
    );

    console.log(
        `Run ID: ${runId}`
    );

    console.log(
        `Report Folder: ${runFolder}`
    );

    console.log('');

    console.log(
        'Test Execution Order:'
    );

    console.log(
        '1. Load Test'
    );

    console.log(
        '2. Stress Test'
    );

    console.log(
        '3. Spike Test'
    );

    console.log(
        '4. Soak Test'
    );

    console.log('');

    // ==========================================
    // Run Tests Sequentially
    // ==========================================

    const completedTests = [];

    for (const test of allTests) {

        const result =
            runTest(
                test,
                runFolder
            );

        completedTests.push(
            result
        );

    }

    // ==========================================
    // Generate Master HTML Report
    // ==========================================

    console.log('');

    console.log(
        '========================================'
    );

    console.log(
        'Generating Master HTML Report...'
    );

    console.log(
        '========================================'
    );

    const htmlOutput = `${runFolder}/othoba-master-performance-report.html`;
    const jsonFiles = completedTests.map(test => test.jsonFile);

    if (jsonFiles.length > 0) {
        const inputArgs = jsonFiles.map(file => `"${file}"`).join(' ');
        execSync(`node utils/htmlReportGenerator.js ${inputArgs} "${htmlOutput}"`, { stdio: 'inherit' });
    }

    // ==========================================
    // Generate Master Excel Report
    // ==========================================

    console.log('');

    console.log(
        '========================================'
    );

    console.log(
        'Generating Master Excel Report...'
    );

    console.log(
        '========================================'
    );

    const excelOutput = `${runFolder}/othoba-performance-summary.xlsx`;

    try {
        buildMasterExcelReport(completedTests, excelOutput);
        console.log(`Master Excel report generated successfully: ${excelOutput}`);
    } catch (error) {
        console.log('');
        console.log('Master Excel report generation skipped.');
    }

    // ==========================================
    // Final Summary
    // ==========================================

    console.log('');

    console.log(
        '========================================'
    );

    console.log(
        'ALL PERFORMANCE TESTS COMPLETED'
    );

    console.log(
        '========================================'
    );

    console.log(
        `Run ID: ${runId}`
    );

    console.log('');

    console.log(
        'Individual JSON Reports:'
    );

    completedTests.forEach(test => {
        console.log(`${test.name}: ${test.jsonFile}`);
        console.log(`HTML: ${test.htmlFile}`);
        console.log(`Excel: ${test.excelFile}`);
    });

    console.log('');

    console.log(
        `Master HTML Report:`
    );

    console.log(
        htmlOutput
    );

    console.log('');

    console.log(
        `Master Excel Report:`
    );

    console.log(
        excelOutput
    );

    console.log('');

    console.log(
        '========================================'
    );

}

// ==========================================
// Command Handling
// ==========================================

const argument =
    process.argv[2];

if (
    argument === '--all'
) {

    runAllTests();

} else {

    console.log('');

    console.log(
        'Please use:'
    );

    console.log('');

    console.log(
        'node scripts/runPerformanceTest.js --all'
    );

}