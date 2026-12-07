# What changes on {version}

We are adding first-party aggregate service-performance, bug-triage and missing-course measurements in {app} so we can fix errors faster, add missing courses and summaries, and keep service costs under control.

- **Service performance and error hotspots:** hourly aggregate counts of requests, HTTP 4xx and 5xx errors (by general route pattern and machine error code, never raw request text), response times, and estimated counts of distinct signed-in accounts using combined statistical counters (without storing individual visitor identifiers or activity histories).
- **Missing course data:** aggregate counts of requests where course summaries, recordings, quizzes, mock exams, schedules or curricula were missing or empty, grouped by programme, course and app feature.
- **Zero-result course searches:** when a search in a public course picker (this term's courses, passed courses or official study notes) returns no match, we keep an aggregate count of the course code or search term and programme (with emails, web addresses and long numbers stripped, and no account ID). Searches in your own notes, imported transcripts or annotations are never stored.
- **AI cost records:** when available, our existing unlinked AI cost records will also note the programme, course and app feature involved. They still contain no name, email address, account ID, notes or answers.
- **No tracking cookies or third-party analytics:** {app} still has no advertising, no third-party tracking tools and no new cookies. All aggregate measurement records are deleted after 90 days, and existing AI consent is unchanged.
