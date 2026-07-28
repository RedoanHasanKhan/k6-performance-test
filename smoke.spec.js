import { runJourney } from './helpers/journey.js';
import { handleSummary as generateSummary } from './helpers/reporting.js';

export const options = {
    vus: 1,
    iterations: 5,
    thresholds: {
        http_req_duration: ['p(95)<1500'],
        http_req_failed: ['rate<0.05'],
    },
};

export default function () {
    runJourney(
        'https://othoba.com',
        __ENV.PHONE_OR_EMAIL,
        __ENV.PASSWORD
    );
}

export function handleSummary(data) {
    return generateSummary(data, 'smoke');
}
