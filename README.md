# Research Oracle

Research Oracle is a Cloudflare Workers app for scientists who want one lucky seed and a slightly mystical explanation for why it should work.

## Features

- Structured experiment intake for experiment type, importance, context, mood, zodiac sign, birthday, and output language
- Automatic request-derived enrichment for:
  - approximate location from Cloudflare IP geolocation
  - local date/time from request timezone
  - local weather via Open-Meteo
- Structured output with:
  - a lucky seed
  - a short explanation
  - a suggested next step
- Browser `localStorage` for form state and recent readings
- Workers AI backend with per-IP rate limiting and a daily quota

## Run it

1. Install dependencies:

   ```bash
   npm install
   ```

2. Authenticate Wrangler:

   ```bash
   npx wrangler login
   ```

3. Start local development:

   ```bash
   npm run dev
   ```

4. Deploy:

   ```bash
   npm run deploy
   ```

## API payload

`POST /api/oracle`

```json
{
  "experimentType": "train rl",
  "importance": "paper deadline",
  "contextChoice": "custom",
  "customContext": "The baseline suddenly looks smarter than the main method.",
  "zodiacSign": "gemini",
  "birthday": "1997-08-14",
  "mood": "deadline panic",
  "outputLanguage": "english"
}
```

## Notes

- Location data comes from `request.cf` when available in Cloudflare Workers
- Weather is fetched server-side from Open-Meteo using request-derived latitude and longitude
- The output is intentionally humorous and should not be mistaken for valid scientific advice
