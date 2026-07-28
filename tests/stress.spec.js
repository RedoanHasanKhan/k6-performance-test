import { runJourney } from "../helpers/journey.js";
import { handleSummary as generateSummary } from "../helpers/reporting.js";

export const options = {
  stages: [
    { duration: "30s", target: 20 }, // ramp up to 20 VUs
    { duration: "30s", target: 40 }, // ramp up to 40 VUs
    { duration: "30s", target: 60 }, // ramp up to 60 VUs (peak)
    { duration: "30s", target: 60 }, // hold at 60 VUs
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
  return generateSummary(data, "stress");
}
