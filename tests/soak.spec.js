/**
 * PRODUCTION LOAD TEST — DO NOT RUN VIA MCP/AUTOMATED TOOL.
 * Manual execution only. Requires explicit go-ahead per run.
 *
 * This test sustains 15 VUs for ~15 minutes against the live othoba.com
 * production site. Running without approval may impact real users and
 * violate the authorized testing window agreed with Brain Station 23.
 */

import { runJourney } from "../helpers/journey.js";
import { handleSummary as generateSummary } from "../helpers/reporting.js";

export const options = {
  stages: [
    { duration: "1m", target: 15 }, // ramp up to 15 VUs
    { duration: "14m", target: 15 }, // hold at 15 VUs for ~14 minutes
    { duration: "1m", target: 0 }, // ramp down to 0 VUs
  ],
  thresholds: {
    http_req_duration: ["p(95)<1500"],
    http_req_failed: ["rate<0.05"],
  },
};

export default function () {
  runJourney("https://othoba.com", __ENV.PHONE_OR_EMAIL, __ENV.PASSWORD);
}

export function handleSummary(data) {
  return generateSummary(data, "soak");
}
