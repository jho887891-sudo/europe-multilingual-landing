# Europe Multilingual Landing — V2.4

## Local preview
1. Open this folder in VS Code.
2. Start Live Server from `index.html` (or run a local static server from this folder).
3. Test language variants with `?lang=fr`, `?lang=en`, `?lang=de`, `?lang=es`, `?lang=it`, `?lang=pt`, `?lang=nl`, and `?lang=pl`.

## Cloudflare Pages
Deploy the contents of this folder as the Pages project root. The `/functions/api/geo.js` function reads the country code from Cloudflare's request metadata. `_redirects` routes language prefixes to the same app shell.

## Configuration
In `config.js`, set `brandName` and fill up to five `whatsappNumbers` slots with international numbers including their country codes. Leave unused slots empty. Each click on a WhatsApp button randomly selects one of the distinct numbers that pass the format check.

## V2.4 changes
- Added the supplied eight-year weight-chart image to `assets/weight-history-chart.webp`.
- Rebuilt comment reaction rows with a like toggle and a reply link to the contact section.
- Increased typography, contrast, image scale and spacing across desktop and mobile.
- Removed the regional edition strip and the internal product-information placeholder note.
- Kept a visible sponsored-content label so the commercial nature of the page remains clear.

Before publication, ensure that testimonial text, personal images, before/after visuals, product claims and reaction counts are genuine, authorized for commercial use, and compliant with the rules of each target market. Do not label reviews as verified unless the purchase/identity has actually been verified.
