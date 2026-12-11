# BMI-BRO

Bangladesh-focused bilingual personal wellness education. Designed & developed by [Soumen Purkayastha](https://github.com/soumen-purkayastha).

## Features
- Exact BMI arithmetic using the general CDC adult categories for eligible adults aged 20 and above.
- Ten individual measurement units and compound height, English/Bangla digits and optional conditional measurement variation.
- General activity education for adults aged 18 and above, independent of BMI eligibility.
- Temporary wellness summaries, deliberate printing, responsive layout, English/Bangla and Light/Dark/System appearance.
- Static HTML, CSS and JavaScript. No application backend or third-party runtime dependencies.

## Local preview
Run `python -m http.server 8766 --bind 127.0.0.1 --directory site` from this repository. Open http://127.0.0.1:8766/ in a browser. Stop with Ctrl+C. Python is only needed for this local preview. The Cloudflare Pages `_headers` configuration requires a compatible host to take effect.

## Scope and privacy
BMI is a screening measure, not diagnosis or treatment. This educational tool has project-specific eligibility safeguards. Measurements are intended to stay within the browser session. The browser, device, hosting provider and any exported copies have their own privacy implications; the host may process IP addresses and ordinary request metadata. No guarantee of secure erasure, clinical validation, accessibility conformance or absolute privacy is made. BMI-BRO is intended as a free, noncommercial educational website for eligible adults.

## Sources and licensing
See [LICENSING.txt](site/LICENSING.txt) for the exact MIT software scope, the CC BY-NC-SA 4.0 educational adaptation scope and CDC, WHO and NHS source notices. There is no blanket MIT licence for the repository. Branding and other excluded materials are reserved as specified in that file.

The website is not an official publication of CDC, WHO or NHS and does not imply endorsement by them.
