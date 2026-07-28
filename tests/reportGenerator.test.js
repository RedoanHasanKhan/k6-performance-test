import { execFileSync } from 'child_process';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const workspaceRoot = path.resolve(__dirname, '..');

const outputPath = path.join(workspaceRoot, 'reports', 'run_individual_load', 'single-report-check.html');
const inputPath = path.join(workspaceRoot, 'reports', 'run_individual_load', 'load.json');

try {
  execFileSync('node', ['utils/htmlReportGenerator.js', inputPath, outputPath], {
    cwd: workspaceRoot,
    stdio: 'pipe',
    encoding: 'utf8'
  });
} catch (error) {
  console.error(error.stdout?.toString() || error.message);
  process.exit(1);
}

const html = fs.readFileSync(outputPath, 'utf8');
if (!html.includes('Overall Result: PASSED') || !html.includes('Threshold details:') || !html.includes('http_req_failed')) {
  console.error('Single-file report generation did not include the expected threshold summary.');
  process.exit(1);
}

console.log('Single-file report generation passed.');
