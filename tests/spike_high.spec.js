/**
 * PRODUCTION LOAD TEST — DO NOT RUN VIA MCP/AUTOMATED TOOL.
 * Manual execution only. Requires explicit go-ahead per run.
 *
 * This test ramps to 500 VUs against the live othoba.com production site.
 * Running without approval may impact real users and violate the authorized
 * testing window agreed with Brain Station 23.
 */

import { runJourney } from "../helpers/journey.js";
import { handleSummary as generateSummary } from "../helpers/reporting.js";

export const options = {
  stages: [
    { duration: "30s", target: 20 }, // ramp up to 100 VUs
    { duration: "30s", target: 500 }, // ramp up to 500 VUs (peak)
    { duration: "30s", target: 500 }, // hold at 500 VUs
    { duration: "30s", target: 0 }, // ramp down to 0 VUs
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
  return generateSummary(data, "spike_high");
}
