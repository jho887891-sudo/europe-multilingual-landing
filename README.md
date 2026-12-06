# Europe Multilingual Landing — V2.4

## Local preview
1. Open this folder in VS Code.
2. Start Live Server from `index.html` (or run a local static server from this folder).
3. Test language variants with `?lang=fr`, `?lang=en`, `?lang=de`, `?lang=es`, `?lang=it`, `?lang=pt`, `?lang=nl`, and `?lang=pl`.

## Cloudflare Pages
Deploy the contents of this folder as the Pages project root. The `/functions/api/geo.js` function reads the country code from Cloudflare's request metadata. `_redirects` routes language prefixes to the same app shell.

## Configuration
The page reads the brand and WhatsApp numbers from the separate [configuration manager's public API](https://site-config-manager.wellness-stories.workers.dev/api/public-config) on every load. Save changes in the manager and reload the landing page to see them. No landing-site rebuild is needed after a configuration update.

`config.js` supplies the fallback brand. If the API is unavailable or returns no valid numbers, the WhatsApp buttons are disabled. When multiple numbers are available, each click picks a different number from the previous click on that page.

## V2.4 changes
- Added the supplied eight-year weight-chart image to `assets/weight-history-chart.webp`.
- Rebuilt comment reaction rows with a like toggle and a reply link to the contact section.
- Increased typography, contrast, image scale and spacing across desktop and mobile.
- Removed the regional edition strip and the internal product-information placeholder note.
- Kept a visible sponsored-content label so the commercial nature of the page remains clear.

Before publication, ensure that testimonial text, personal images, before/after visuals, product claims and reaction counts are genuine, authorized for commercial use, and compliant with the rules of each target market. Do not label reviews as verified unless the purchase/identity has actually been verified.
