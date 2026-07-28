import { runJourney } from "../helpers/journey.js";
import { handleSummary as generateSummary } from "../helpers/reporting.js";

export const options = {
  stages: [
    { duration: "30s", target: 5 }, // ramp up to 5 VUs
    { duration: "30s", target: 10 }, // ramp up to 10 VUs (peak)
    { duration: "30s", target: 10 }, // hold at 10 VUs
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
  return generateSummary(data, "load");
}
