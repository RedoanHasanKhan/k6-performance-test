import { runJourney } from "../helpers/journey.js";
import { handleSummary as generateSummary } from "../helpers/reporting.js";

export const options = {
  stages: [
    { duration: "10s", target: 0 }, // start at 0
    { duration: "10s", target: 100 }, // spike to 100 VUs
    { duration: "20s", target: 100 }, // hold spike
    { duration: "10s", target: 0 }, // ramp down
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
  return generateSummary(data, "spike");
}
