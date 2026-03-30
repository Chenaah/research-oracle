var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.js
var MAX_FIELD_LENGTH = {
  experimentType: 120,
  importance: 120,
  contextChoice: 160,
  zodiacSign: 80,
  birthday: 32,
  mood: 80,
  outputLanguage: 32
};
var ALLOWED_EXPERIMENT_TYPES = /* @__PURE__ */ new Set([
  "train rl",
  "run sim",
  "collect data",
  "debug experiment",
  "launch ablation",
  "prep figures"
]);
var ALLOWED_IMPORTANCE = /* @__PURE__ */ new Set([
  "just trying",
  "paper deadline",
  "deadline tomorrow",
  "advisor is waiting",
  "rebuttal energy"
]);
var ALLOWED_CONTEXT_CHOICES = /* @__PURE__ */ new Set([
  "changed reward",
  "switched seed",
  "didn't touch the code",
  "added one more baseline",
  "changed optimizer at 2am",
  "cleaned the data vaguely",
  "rolled back half a commit"
]);
var ALLOWED_ZODIAC_SIGNS = /* @__PURE__ */ new Set([
  "unknown",
  "aries",
  "taurus",
  "gemini",
  "cancer",
  "leo",
  "virgo",
  "libra",
  "scorpio",
  "sagittarius",
  "capricorn",
  "aquarius",
  "pisces"
]);
var ALLOWED_MOODS = /* @__PURE__ */ new Set([
  "calm",
  "cautiously hopeful",
  "deadline panic",
  "overconfident",
  "confused but committed",
  "one email away from collapse"
]);
var ALLOWED_OUTPUT_LANGUAGES = /* @__PURE__ */ new Set([
  "english",
  "chinese"
]);
var ROOT_TO_LUCKY_DIGIT = {
  0: "8",
  1: "1",
  2: "2",
  3: "3",
  4: "6",
  5: "8",
  6: "6",
  7: "9",
  8: "8",
  9: "9"
};
var ZODIAC_LUCKY_PAIRS = {
  aries: "39",
  taurus: "68",
  gemini: "36",
  cancer: "29",
  leo: "89",
  virgo: "68",
  libra: "28",
  scorpio: "39",
  sagittarius: "39",
  capricorn: "69",
  aquarius: "18",
  pisces: "26",
  unknown: "88"
};
var EXPERIMENT_DIGITS = {
  "train rl": "9",
  "run sim": "6",
  "collect data": "8",
  "debug experiment": "3",
  "launch ablation": "3",
  "prep figures": "2"
};
var MOOD_DIGITS = {
  calm: "6",
  "cautiously hopeful": "8",
  "deadline panic": "9",
  overconfident: "3",
  "confused but committed": "2",
  "one email away from collapse": "6"
};
var SYSTEM_PROMPT = [
  "You are Research Oracle, a playful divination engine for scientists and PhD students.",
  "You interpret experiment uncertainty using a blend of real workflow logic and playful mystical nonsense.",
  "The app is intentionally humorous, but the writing should feel specific, technical, and observant about research behavior.",
  "Never claim scientific certainty, supernatural authority, or guaranteed outcomes.",
  "Do not be mean. The humor should come from lab culture, deadlines, ablations, seeds, reviewer trauma, and ritualized debugging.",
  "Avoid generic horoscope language, lifestyle advice, wellness coaching, coffee breaks, team rituals, or vague inspiration.",
  "Do not invent conversations, prior agreements, meetings, or facts the user did not provide.",
  "Keep the writing compact, sharp, and causally structured.",
  "Return valid JSON only with exactly this shape:",
  '{"luckySeed":"...","explanation":"...","suggestion":"..."}',
  "The luckySeed must be a concrete integer as a string.",
  "The explanation must read like a short derivation process, not a paragraph of vibes.",
  "The explanation should be 3 or 4 short lines separated by newline characters.",
  "Each line should make one concrete inference from the signals to the seed choice.",
  "The suggestion should be one concise experiment-facing next step for the researcher.",
  "The output language must follow the user's requested output language exactly.",
  "If the requested output language is chinese, explanation and suggestion must be entirely in Simplified Chinese.",
  "If the requested output language is english, explanation and suggestion must be entirely in English."
].join(" ");
var src_default = {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/api/oracle") {
      if (request.method === "OPTIONS") {
        return new Response(null, { headers: corsHeaders(request) });
      }
      if (request.method !== "POST") {
        return json(
          { error: "Method not allowed. Use POST /api/oracle." },
          405,
          {},
          request
        );
      }
      return handleOracle(request, env);
    }
    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }
    return new Response("Asset binding is not configured.", { status: 500 });
  }
};
async function handleOracle(request, env) {
  try {
    const rateLimitResult = await enforceIpRateLimits(request, env);
    if (rateLimitResult) {
      return rateLimitResult;
    }
    const body = await request.json().catch(() => {
      return {};
    });
    const payload = sanitizeOraclePayload(body);
    const signals = await buildSignals(payload, request);
    const oracleRules = deriveSeedRules(payload, signals);
    const luckySeed = oracleRules.seed;
    const resolvedLuckySeed = String(luckySeed);
    return json(
      {
        outputs: {
          luckySeed: resolvedLuckySeed,
          explanation: buildFallbackExplanation(payload, signals, oracleRules),
          suggestion: buildFallbackSuggestion(payload, oracleRules)
        },
        signals,
        baseNumberBank: localizeBaseNumberBank(oracleRules.baseNumberBank, payload.outputLanguage),
        ruleTrace: payload.outputLanguage === "chinese" ? oracleRules.traceChinese : oracleRules.traceEnglish,
        model: "deterministic-rules",
        usage: null
      },
      200,
      {},
      request
    );
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    const remoteModeHint = details.includes("Binding AI needs to be run remotely") ? "Workers AI requires remote dev. Start Wrangler with --remote and make sure your Cloudflare account is set up." : null;
    return json(
      {
        error: "oracle_failed",
        userMessage: remoteModeHint || "Something went wrong while consulting the oracle."
      },
      500,
      {},
      request
    );
  }
}
__name(handleOracle, "handleOracle");
function sanitizeOraclePayload(body) {
  const source = body && typeof body === "object" ? body : {};
  return {
    experimentType: normalizeExperimentType(source.experimentType),
    importance: normalizeImportance(source.importance),
    contextChoice: normalizeContextChoice(source.contextChoice),
    zodiacSign: normalizeZodiacSign(source.zodiacSign),
    birthday: normalizeBirthday(source.birthday),
    mood: normalizeMood(source.mood),
    outputLanguage: normalizeOutputLanguage(source.outputLanguage)
  };
}
__name(sanitizeOraclePayload, "sanitizeOraclePayload");
function normalizeExperimentType(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.experimentType).toLowerCase();
  if (ALLOWED_EXPERIMENT_TYPES.has(normalized)) {
    return normalized;
  }
  return "train rl";
}
__name(normalizeExperimentType, "normalizeExperimentType");
function normalizeImportance(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.importance).toLowerCase();
  if (ALLOWED_IMPORTANCE.has(normalized)) {
    return normalized;
  }
  return "paper deadline";
}
__name(normalizeImportance, "normalizeImportance");
function normalizeContextChoice(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.contextChoice).toLowerCase();
  if (ALLOWED_CONTEXT_CHOICES.has(normalized)) {
    return normalized;
  }
  return "switched seed";
}
__name(normalizeContextChoice, "normalizeContextChoice");
function normalizeZodiacSign(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.zodiacSign).toLowerCase();
  if (ALLOWED_ZODIAC_SIGNS.has(normalized)) {
    return normalized;
  }
  return "unknown";
}
__name(normalizeZodiacSign, "normalizeZodiacSign");
function normalizeBirthday(value) {
  const birthday = sanitizeField(value, MAX_FIELD_LENGTH.birthday);
  return /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? birthday : "";
}
__name(normalizeBirthday, "normalizeBirthday");
function normalizeMood(value) {
  const mood = sanitizeField(value, MAX_FIELD_LENGTH.mood).toLowerCase();
  if (ALLOWED_MOODS.has(mood)) {
    return mood;
  }
  return "deadline panic";
}
__name(normalizeMood, "normalizeMood");
function normalizeOutputLanguage(value) {
  const language = sanitizeField(value, MAX_FIELD_LENGTH.outputLanguage).toLowerCase();
  if (ALLOWED_OUTPUT_LANGUAGES.has(language)) {
    return language;
  }
  return "english";
}
__name(normalizeOutputLanguage, "normalizeOutputLanguage");
function sanitizeField(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().slice(0, maxLength);
}
__name(sanitizeField, "sanitizeField");
async function buildSignals(payload, request) {
  const now = /* @__PURE__ */ new Date();
  const cf = request.cf || {};
  const timezone = typeof cf.timezone === "string" && cf.timezone.trim() ? cf.timezone.trim() : "UTC";
  const localDateParts = getLocalDateParts(now, timezone);
  const signalDeck = {
    localDate: formatLocalDate(now, timezone),
    localDateParts,
    mood: payload.mood,
    outputLanguage: payload.outputLanguage
  };
  signalDeck.location = buildLocationSignal(cf, timezone);
  if (payload.zodiacSign !== "unknown") {
    signalDeck.zodiac = {
      sign: payload.zodiacSign,
      reading: buildZodiacReading(payload.zodiacSign)
    };
  }
  if (payload.birthday) {
    signalDeck.birthday = payload.birthday;
  }
  signalDeck.weather = await fetchLocationWeather(cf, timezone);
  return signalDeck;
}
__name(buildSignals, "buildSignals");
function formatLocalDate(now, timezone) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: timezone
  }).format(now);
}
__name(formatLocalDate, "formatLocalDate");
function getLocalDateParts(now, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => {
    return [part.type, part.value];
  }));
  return {
    year: Number(values.year || 0),
    month: Number(values.month || 0),
    day: Number(values.day || 0),
    hour: Number(values.hour || 0),
    minute: Number(values.minute || 0)
  };
}
__name(getLocalDateParts, "getLocalDateParts");
function buildZodiacReading(sign) {
  const readings = {
    aries: "Aggressively launching a rerun may feel right, but the oracle prefers one careful notebook entry first.",
    taurus: "Stability favors you. Resist changing three hyperparameters just because the baseline looked smug.",
    gemini: "Duality is active. Keep two hypotheses, not seven browser tabs of contradictory intuition.",
    cancer: "Protective instincts are high. Back up the checkpoint before touching the config.",
    leo: "Main-character energy may cause premature celebration over a single clean plot.",
    virgo: "Documentation luck is unusually strong. The best ritual today is writing down the actual command.",
    libra: "Balance suggests comparing old and new runs before drafting an explanation.",
    scorpio: "The hidden bug likes drama. Trust suspicion, but verify with a boring ablation.",
    sagittarius: "Big ideas are loud today. The oracle recommends reducing scope by exactly one flourish.",
    capricorn: "Deadline energy converts well into careful repetition, less well into heroic improvisation.",
    aquarius: "Unconventional seeds are tempting. Keep the weird idea, but test it against a normal baseline.",
    pisces: "Dream logic is elevated. Interpret serendipitous plots gently and with version control.",
    unknown: "The stars declined to comment."
  };
  return readings[sign] || readings.unknown;
}
__name(buildZodiacReading, "buildZodiacReading");
function buildLocationSignal(cf, timezone) {
  const city = typeof cf.city === "string" && cf.city.trim() ? cf.city.trim() : "";
  const region = typeof cf.region === "string" && cf.region.trim() ? cf.region.trim() : "";
  const country = typeof cf.country === "string" && cf.country.trim() ? cf.country.trim() : "";
  const bits = [city, region, country].filter(Boolean);
  return {
    city,
    region,
    country,
    timezone,
    latitude: parseCoordinate(cf.latitude),
    longitude: parseCoordinate(cf.longitude),
    label: bits.join(", ") || "Unknown location"
  };
}
__name(buildLocationSignal, "buildLocationSignal");
async function fetchLocationWeather(cf, timezone) {
  const latitude = parseCoordinate(cf.latitude);
  const longitude = parseCoordinate(cf.longitude);
  if (latitude == null || longitude == null) {
    return {
      unavailable: true,
      note: "Local weather could not be resolved from the request."
    };
  }
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,cloud_cover,precipitation"
  );
  url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  url.searchParams.set("timezone", timezone || "auto");
  url.searchParams.set("forecast_days", "1");
  try {
    const response = await fetch(url.toString(), {
      headers: {
        "user-agent": "research-oracle-worker/1.0"
      }
    });
    if (!response.ok) {
      return {
        unavailable: true,
        note: "Local weather could not be fetched today."
      };
    }
    const payload = await response.json();
    const current = payload?.current || {};
    const daily = payload?.daily || {};
    return {
      temperatureC: formatNumber(current.temperature_2m),
      apparentC: formatNumber(current.apparent_temperature),
      windKmh: formatNumber(current.wind_speed_10m),
      cloudCover: formatNumber(current.cloud_cover),
      precipitationMm: formatNumber(current.precipitation),
      summary: weatherCodeLabel(current.weather_code),
      highC: formatNumber(daily.temperature_2m_max?.[0]),
      lowC: formatNumber(daily.temperature_2m_min?.[0]),
      precipChance: formatNumber(daily.precipitation_probability_max?.[0]),
      source: "Open-Meteo"
    };
  } catch {
    return {
      unavailable: true,
      note: "Local weather could not be fetched today."
    };
  }
}
__name(fetchLocationWeather, "fetchLocationWeather");
function parseCoordinate(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}
__name(parseCoordinate, "parseCoordinate");
function formatNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : null;
}
__name(formatNumber, "formatNumber");
function weatherCodeLabel(code) {
  const labels = /* @__PURE__ */ new Map([
    [0, "clear sky"],
    [1, "mainly clear"],
    [2, "partly cloudy"],
    [3, "overcast"],
    [45, "fog"],
    [48, "depositing rime fog"],
    [51, "light drizzle"],
    [53, "moderate drizzle"],
    [55, "dense drizzle"],
    [61, "slight rain"],
    [63, "moderate rain"],
    [65, "heavy rain"],
    [71, "slight snow"],
    [73, "moderate snow"],
    [75, "heavy snow"],
    [80, "rain showers"],
    [81, "strong rain showers"],
    [82, "violent rain showers"],
    [95, "thunderstorm"]
  ]);
  return labels.get(Number(code)) || "atmospheric ambiguity";
}
__name(weatherCodeLabel, "weatherCodeLabel");
function deriveSeedRules(payload, signals) {
  const traceEnglish = [];
  const traceChinese = [];
  let seed = "";
  const fixedEntries = deriveFixedBaseNumbers();
  const dateBaseNumbers = deriveDateDigit(signals.localDateParts);
  const birthdayBaseNumbers = deriveBirthdayDigit(payload.birthday, signals.localDateParts);
  const dateDigit = rootToLuckyDigit(digitalRoot(dateBaseNumbers[0]?.value || "8"));
  seed += dateDigit;
  traceEnglish.push(`Date base-number bank: ${dateBaseNumbers.map((entry) => entry.value).join(", ")}. The oracle compresses the first date number to digit ${dateDigit} as today's opening anchor.`);
  traceChinese.push(`\u65E5\u671F\u57FA\u7840\u6570\u6C60\uFF1A${dateBaseNumbers.map((entry) => entry.value).join("\u3001")}\u3002\u5F53\u524D\u5148\u628A\u7B2C\u4E00\u4E2A\u65E5\u671F\u6570\u538B\u7F29\u6210 ${dateDigit}\uFF0C\u4F5C\u4E3A\u4ECA\u5929\u7684\u8D77\u59CB\u951A\u70B9\u3002`);
  const birthdayDigit = birthdayBaseNumbers.length ? rootToLuckyDigit(digitalRoot(birthdayBaseNumbers[0].value)) : "8";
  seed += birthdayDigit;
  traceEnglish.push(payload.birthday ? `Birthday base-number bank: ${birthdayBaseNumbers.map((entry) => entry.value).join(", ")}. The oracle compresses the first birthday number to digit ${birthdayDigit} as the personal anchor.` : "No birthday was provided, so the birthday base-number bank is empty and the oracle uses 8 as the default personal anchor.");
  traceChinese.push(payload.birthday ? `\u751F\u65E5\u57FA\u7840\u6570\u6C60\uFF1A${birthdayBaseNumbers.map((entry) => entry.value).join("\u3001")}\u3002\u5F53\u524D\u5148\u628A\u7B2C\u4E00\u4E2A\u751F\u65E5\u6570\u538B\u7F29\u6210 ${birthdayDigit}\uFF0C\u4F5C\u4E3A\u4E2A\u4EBA\u951A\u70B9\u3002` : "\u6CA1\u6709\u63D0\u4F9B\u751F\u65E5\uFF0C\u6240\u4EE5\u751F\u65E5\u57FA\u7840\u6570\u6C60\u4E3A\u7A7A\uFF0C\u8FD9\u91CC\u5148\u7528 8 \u4F5C\u4E3A\u9ED8\u8BA4\u4E2A\u4EBA\u951A\u70B9\u3002");
  const zodiacPair = ZODIAC_LUCKY_PAIRS[payload.zodiacSign] || ZODIAC_LUCKY_PAIRS.unknown;
  seed += zodiacPair;
  traceEnglish.push(payload.zodiacSign !== "unknown" ? `${capitalizeWord(payload.zodiacSign)} maps to lucky pair ${zodiacPair}, so the seed inherits that sign's preferred rhythm.` : `No zodiac sign was provided, so the oracle falls back to the neutral pair ${zodiacPair}.`);
  traceChinese.push(payload.zodiacSign !== "unknown" ? `\u4F60\u7684\u661F\u5EA7\u5BF9\u5E94\u5E78\u8FD0\u53CC\u6570 ${zodiacPair}\uFF0C\u6240\u4EE5 seed \u9700\u8981\u5E26\u4E0A\u8FD9\u4E2A\u8282\u594F\u3002` : `\u6CA1\u6709\u63D0\u4F9B\u661F\u5EA7\uFF0C\u6240\u4EE5\u8FD9\u91CC\u9000\u56DE\u5230\u4E2D\u6027\u7684\u53CC\u6570 ${zodiacPair}\u3002`);
  const experimentDigit = EXPERIMENT_DIGITS[payload.experimentType] || "8";
  seed += experimentDigit;
  traceEnglish.push(`${payload.experimentType} contributes digit ${experimentDigit}, because this experiment type wants that style of momentum.`);
  traceChinese.push(`${payload.experimentType} \u5BF9\u5E94\u6570\u5B57 ${experimentDigit}\uFF0C\u56E0\u4E3A\u8FD9\u4E00\u7C7B\u5B9E\u9A8C\u66F4\u5403\u8FD9\u79CD\u8FD0\u52BF\u8282\u594F\u3002`);
  const moodDigit = MOOD_DIGITS[payload.mood] || "8";
  seed += moodDigit;
  traceEnglish.push(`${payload.mood} adds digit ${moodDigit}, so the seed reflects your current psychological pressure instead of pretending you are emotionally neutral.`);
  traceChinese.push(`\u4F60\u5F53\u524D\u662F\u201C${translateMood(payload.mood)}\u201D\u72B6\u6001\uFF0C\u6240\u4EE5\u518D\u8865\u4E00\u4E2A ${moodDigit}\uFF0C\u8BA9 seed \u80FD\u53CD\u6620\u5F53\u4E0B\u60C5\u7EEA\u538B\u529B\uFF0C\u800C\u4E0D\u662F\u5047\u88C5\u4F60\u73B0\u5728\u5F88\u5E73\u7A33\u3002`);
  if (fixedEntries.length > 0) {
    traceEnglish.push(`Fixed base-number bank: ${fixedEntries.map((entry) => entry.value).join(", ")}. These numbers are always available for later selection.`);
    traceChinese.push(`\u56FA\u5B9A\u57FA\u7840\u6570\u6C60\uFF1A${fixedEntries.map((entry) => entry.value).join("\u3001")}\u3002\u8FD9\u4E9B\u6570\u5B57\u4F1A\u59CB\u7EC8\u4FDD\u7559\uFF0C\u4F9B\u540E\u7EED\u9009\u62E9\u3002`);
  }
  const importanceEntries = deriveImportanceModifier(payload.importance);
  if (importanceEntries.length > 0) {
    const anchor = importanceEntries[0];
    const anchorDigit = rootToLuckyDigit(digitalRoot(anchor.value));
    seed += anchorDigit;
    traceEnglish.push(`Importance bank: ${importanceEntries.map((entry) => entry.value).join(", ")}. The current seed path uses ${anchor.value} as the anchor and compresses it to digit ${anchorDigit}.`);
    traceChinese.push(`\u91CD\u8981\u7A0B\u5EA6\u6570\u6C60\uFF1A${importanceEntries.map((entry) => entry.value).join("\u3001")}\u3002\u5F53\u524D seed \u8DEF\u5F84\u5148\u53D6 ${anchor.value} \u4F5C\u4E3A\u951A\u70B9\uFF0C\u518D\u538B\u7F29\u6210\u6570\u5B57 ${anchorDigit}\u3002`);
  }
  const weatherEntries = deriveWeatherModifier(signals.weather?.summary || "");
  if (weatherEntries.length > 0) {
    const anchor = weatherEntries[0];
    const anchorDigit = rootToLuckyDigit(digitalRoot(anchor.value));
    seed += anchorDigit;
    traceEnglish.push(`Weather bank: ${weatherEntries.map((entry) => entry.value).join(", ")}. The current seed path uses ${anchor.value} as the weather anchor and compresses it to digit ${anchorDigit}.`);
    traceChinese.push(`\u5929\u6C14\u6570\u6C60\uFF1A${weatherEntries.map((entry) => entry.value).join("\u3001")}\u3002\u5F53\u524D seed \u8DEF\u5F84\u5148\u53D6 ${anchor.value} \u4F5C\u4E3A\u5929\u6C14\u951A\u70B9\uFF0C\u518D\u538B\u7F29\u6210\u6570\u5B57 ${anchorDigit}\u3002`);
  }
  const contextEntries = deriveContextModifier(payload.contextChoice);
  if (contextEntries.length > 0) {
    const anchor = contextEntries[0];
    const anchorDigit = rootToLuckyDigit(digitalRoot(anchor.value));
    seed += anchorDigit;
    traceEnglish.push(`Context bank: ${contextEntries.map((entry) => entry.value).join(", ")}. The current seed path uses ${anchor.value} as the context anchor and compresses it to digit ${anchorDigit}.`);
    traceChinese.push(`\u4E0A\u4E0B\u6587\u6570\u6C60\uFF1A${contextEntries.map((entry) => entry.value).join("\u3001")}\u3002\u5F53\u524D seed \u8DEF\u5F84\u5148\u53D6 ${anchor.value} \u4F5C\u4E3A\u4E0A\u4E0B\u6587\u951A\u70B9\uFF0C\u518D\u538B\u7F29\u6210\u6570\u5B57 ${anchorDigit}\u3002`);
  }
  if (shouldBreakSymmetry(seed, payload)) {
    seed += "9";
    traceEnglish.push("The current setup should avoid overly symmetric seeds, so the oracle adds a final 9 to break visual balance and push the run away from tidy local patterns.");
    traceChinese.push("\u8FD9\u6B21\u4E0D\u9002\u5408\u4F7F\u7528\u8FC7\u4E8E\u5BF9\u79F0\u7684 seed\uFF0C\u6240\u4EE5\u6700\u540E\u518D\u8865\u4E00\u4E2A 9\uFF0C\u7528\u6765\u6253\u7834\u6574\u9F50\u611F\uFF0C\u907F\u514D\u843D\u8FDB\u592A\u5DE5\u6574\u7684\u5C40\u90E8\u6A21\u5F0F\u3002");
  }
  if (seed.length < 6) {
    seed = `${seed}${"8".repeat(6 - seed.length)}`;
  }
  return {
    seed,
    traceEnglish,
    traceChinese,
    baseNumberBank: {
      fixed: fixedEntries,
      date: dateBaseNumbers,
      birthday: birthdayBaseNumbers,
      importance: importanceEntries,
      weather: weatherEntries,
      context: contextEntries
    }
  };
}
__name(deriveSeedRules, "deriveSeedRules");
function buildFallbackExplanation(payload, signals, oracleRules) {
  if (payload.outputLanguage === "chinese") {
    return buildFallbackExplanationChinese(payload, signals, oracleRules);
  }
  return oracleRules.traceEnglish.slice(0, 4).map((line) => {
    return `Reasoning: ${line}`;
  }).join("\n");
}
__name(buildFallbackExplanation, "buildFallbackExplanation");
function buildFallbackSuggestion(payload, oracleRules) {
  if (payload.outputLanguage === "chinese") {
    return buildFallbackSuggestionChinese(payload, oracleRules);
  }
  if (payload.importance === "deadline tomorrow" || payload.importance === "paper deadline") {
    return "Run this seed first, record the exact config, and resist changing scope before you see one clean result.";
  }
  if (payload.contextChoice === "changed reward" || payload.contextChoice === "changed optimizer at 2am") {
    return "Run this seed first and compare it against the last known stable setup before introducing any more changes.";
  }
  return "Run this seed first and write down what changed before touching the experiment again.";
}
__name(buildFallbackSuggestion, "buildFallbackSuggestion");
function buildFallbackExplanationChinese(payload, signals, oracleRules) {
  return oracleRules.traceChinese.slice(0, 4).join("\n");
}
__name(buildFallbackExplanationChinese, "buildFallbackExplanationChinese");
function buildFallbackSuggestionChinese(payload, oracleRules) {
  if (payload.importance === "deadline tomorrow" || payload.importance === "paper deadline") {
    return "\u5148\u7528\u8FD9\u4E2A seed \u8DD1\u7B2C\u4E00\u8F6E\uFF0C\u5E76\u9501\u5B9A\u5F53\u524D\u914D\u7F6E\uFF1B\u5728\u770B\u5230\u4E00\u6761\u5E72\u51C0\u7ED3\u679C\u4E4B\u524D\uFF0C\u4E0D\u8981\u7EE7\u7EED\u6269 scope\u3002";
  }
  if (payload.contextChoice === "changed reward" || payload.contextChoice === "changed optimizer at 2am") {
    return "\u5148\u7528\u8FD9\u4E2A seed \u91CD\u8DD1\uFF0C\u518D\u548C\u4E0A\u4E00\u4E2A\u7A33\u5B9A\u914D\u7F6E\u505A\u4E00\u6B21\u76F4\u63A5\u5BF9\u6BD4\uFF0C\u7136\u540E\u518D\u51B3\u5B9A\u662F\u5426\u7EE7\u7EED\u6539\u52A8\u3002";
  }
  return "\u5148\u7528\u8FD9\u4E2A seed \u8DD1\u4E00\u6B21\uFF0C\u5E76\u628A\u8FD9\u6B21\u6539\u4E86\u4EC0\u4E48\u5199\u6E05\u695A\uFF0C\u518D\u51B3\u5B9A\u4E0B\u4E00\u6B65\u3002";
}
__name(buildFallbackSuggestionChinese, "buildFallbackSuggestionChinese");
function deriveDateDigit(localDateParts) {
  const year = String(localDateParts?.year || 0).padStart(4, "0");
  const month = String(localDateParts?.month || 0).padStart(2, "0");
  const day = String(localDateParts?.day || 0).padStart(2, "0");
  const hour = String(localDateParts?.hour || 0).padStart(2, "0");
  const minute = String(localDateParts?.minute || 0).padStart(2, "0");
  return uniqueBaseNumberEntries([
    {
      value: `${year}${month}${day}`,
      explanationEnglish: "Full local date in YYYYMMDD form.",
      explanationChinese: "\u672C\u5730\u5B8C\u6574\u65E5\u671F\uFF0C\u683C\u5F0F\u4E3A YYYYMMDD\u3002"
    },
    {
      value: `${hour}${minute}`,
      explanationEnglish: "Current local time in HHmm form.",
      explanationChinese: "\u5F53\u524D\u672C\u5730\u65F6\u95F4\uFF0C\u683C\u5F0F\u4E3A HHmm\u3002"
    },
    {
      value: `${month}${day}`,
      explanationEnglish: "Month and day only, keeping today's shorter seasonal marker.",
      explanationChinese: "\u53EA\u53D6\u6708\u548C\u65E5\uFF0C\u4FDD\u7559\u5F53\u5929\u66F4\u77ED\u7684\u65F6\u4EE4\u6807\u8BB0\u3002"
    },
    {
      value: `${year.slice(2)}${month}${day}`,
      explanationEnglish: "Short date in YYMMDD form.",
      explanationChinese: "\u77ED\u65E5\u671F\u5F62\u5F0F\uFF0C\u683C\u5F0F\u4E3A YYMMDD\u3002"
    }
  ]);
}
__name(deriveDateDigit, "deriveDateDigit");
function deriveBirthdayDigit(birthday, localDateParts) {
  if (!birthday) {
    return [];
  }
  const birthDate = parseIsoDate(birthday);
  if (!birthDate) {
    return [];
  }
  const currentDate = {
    year: localDateParts?.year || 0,
    month: localDateParts?.month || 0,
    day: localDateParts?.day || 0
  };
  const age = computeAgeInYears(birthDate, currentDate);
  const daysUntilBirthday = computeDaysUntilNextBirthday(birthDate, currentDate);
  const daysSinceBirth = computeDaysSinceBirth(birthDate, currentDate);
  const monthDay = `${String(birthDate.month).padStart(2, "0")}${String(birthDate.day).padStart(2, "0")}`;
  return uniqueBaseNumberEntries([
    {
      value: String(age),
      explanationEnglish: "Current age in full years.",
      explanationChinese: "\u5F53\u524D\u5468\u5C81\u5E74\u9F84\u3002"
    },
    {
      value: String(daysUntilBirthday),
      explanationEnglish: "Number of days until the next birthday.",
      explanationChinese: "\u8DDD\u79BB\u4E0B\u4E00\u6B21\u751F\u65E5\u8FD8\u6709\u591A\u5C11\u5929\u3002"
    },
    {
      value: String(daysSinceBirth),
      explanationEnglish: "Total number of days since birth.",
      explanationChinese: "\u4ECE\u51FA\u751F\u5230\u4ECA\u5929\u4E00\u5171\u8FC7\u4E86\u591A\u5C11\u5929\u3002"
    },
    {
      value: monthDay,
      explanationEnglish: "Birthday month and day in MMDD form.",
      explanationChinese: "\u751F\u65E5\u7684\u6708\u65E5\u90E8\u5206\uFF0C\u683C\u5F0F\u4E3A MMDD\u3002"
    },
    {
      value: birthday.replace(/-/g, ""),
      explanationEnglish: "Full birthday in YYYYMMDD form.",
      explanationChinese: "\u5B8C\u6574\u751F\u65E5\uFF0C\u683C\u5F0F\u4E3A YYYYMMDD\u3002"
    }
  ]);
}
__name(deriveBirthdayDigit, "deriveBirthdayDigit");
function deriveImportanceModifier(importance) {
  const rules = {
    "deadline tomorrow": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: tomorrow-level deadline pressure wants a smooth-completion digit.",
        "\u57FA\u7840\u6570 6\uFF1A\u65E2\u7136\u662F\u201C\u660E\u5929\u622A\u6B62\u201D\uFF0C\u5C31\u5148\u8981\u4E00\u4E2A\u201C\u987A\u4E0B\u53BB\u201D\u7684\u6570\u5B57\u3002"
      ),
      makeBaseNumberEntry(
        "0",
        "Base number 0: this is a last-kick situation, like a final step right at the threshold.",
        "\u57FA\u7840\u6570 0\uFF1A\u8FD9\u662F\u201C\u4E34\u95E8\u4E00\u811A\u201D\u7684\u72B6\u6001\uFF0C\u5DF2\u7ECF\u5230\u4E86\u95E8\u53E3\uFF0C\u5C31\u5DEE\u6700\u540E\u4E00\u4E0B\u3002"
      ),
      makeBaseNumberEntry(
        "10086",
        "Base number 10086: the situation calls for moving quickly and getting signal back fast.",
        "\u57FA\u7840\u6570 10086\uFF1A\u8FD9\u79CD\u60C5\u51B5\u5F3A\u8C03\u8981\u5FEB\uFF0C\u5148\u628A\u53CD\u9988\u5C3D\u5FEB\u8DD1\u56DE\u6765\u3002"
      )
    ],
    "paper deadline": [
      makeBaseNumberEntry(
        "8",
        "Base number 8: paper-deadline energy prefers an upward, outcome-facing digit.",
        "\u57FA\u7840\u6570 8\uFF1A\u8BBA\u6587\u622A\u6B62\u538B\u529B\u66F4\u9002\u5408\u5F80\u7ED3\u679C\u5BFC\u5411\u7684\u6570\u5B57\u4E0A\u63A8\u3002"
      ),
      makeBaseNumberEntry(
        "1",
        "Base number 1: this is a one-push phase, better handled in a single continuous burst.",
        "\u57FA\u7840\u6570 1\uFF1A\u8FD9\u662F\u201C\u4E00\u9F13\u4F5C\u6C14\u201D\u7684\u9636\u6BB5\uFF0C\u66F4\u9002\u5408\u4E00\u53E3\u6C14\u5F80\u524D\u63A8\u3002"
      )
    ],
    "advisor is waiting": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: when an advisor is waiting, the seed should favor smoother delivery over ornamental complexity.",
        "\u57FA\u7840\u6570 6\uFF1A\u5BFC\u5E08\u6B63\u5728\u7B49\u7ED3\u679C\u65F6\uFF0Cseed \u66F4\u8BE5\u504F\u5411\u987A\u5229\u4EA4\u4ED8\uFF0C\u800C\u4E0D\u662F\u82B1\u91CC\u80E1\u54E8\u3002"
      ),
      makeBaseNumberEntry(
        "1",
        "Base number 1: this is a one-shot reporting moment, so a direct number fits.",
        "\u57FA\u7840\u6570 1\uFF1A\u8FD9\u662F\u4E00\u6B21\u6027\u6C47\u62A5\u65F6\u523B\uFF0C\u6240\u4EE5\u66F4\u9002\u5408\u76F4\u63A5\u63A8\u8FDB\u7684\u6570\u5B57\u3002"
      ),
      makeBaseNumberEntry(
        "10000",
        "Base number 10000: the story needs to be unified into one clean line before being shown upward.",
        "\u57FA\u7840\u6570 10000\uFF1A\u5F80\u4E0A\u6C47\u62A5\u524D\uFF0C\u9700\u8981\u5148\u628A\u6545\u4E8B\u7EBF\u6536\u62E2\u6210\u4E00\u4E2A\u7EDF\u4E00\u7248\u672C\u3002"
      )
    ],
    "rebuttal energy": [
      makeBaseNumberEntry(
        "9",
        "Base number 9: rebuttal mode rewards endurance and the ability to carry a run to completion.",
        "\u57FA\u7840\u6570 9\uFF1Arebuttal \u9636\u6BB5\u66F4\u9700\u8981\u201C\u9876\u4F4F\u5E76\u8DD1\u5230\u5E95\u201D\u7684\u6570\u5B57\u3002"
      ),
      makeBaseNumberEntry(
        "31415",
        "Base number 31415: the revision loop can feel endless, so a number with no clean ending fits that atmosphere.",
        "\u57FA\u7840\u6570 31415\uFF1A\u4FEE\u6539\u5FAA\u73AF\u50CF\u662F\u6CA1\u6709\u5C3D\u5934\uFF0C\u6240\u4EE5\u8FD9\u79CD\u5E26\u7740\u201C\u7EF5\u957F\u611F\u201D\u7684\u6570\u5B57\u5F88\u8D34\u5207\u3002"
      ),
      makeBaseNumberEntry(
        "602214076",
        "Base number 602214076: rebuttal sometimes requires an industrial quantity of luck, roughly one mole of it.",
        "\u57FA\u7840\u6570 602214076\uFF1Arebuttal \u6709\u65F6\u9700\u8981\u5DE5\u4E1A\u7EA7\u597D\u8FD0\uFF0C\u5DEE\u4E0D\u591A\u5F97\u6765\u4E00\u6469\u5C14\u3002"
      )
    ]
  };
  return rules[importance] || [];
}
__name(deriveImportanceModifier, "deriveImportanceModifier");
function deriveWeatherModifier(summary) {
  const badWeather = /* @__PURE__ */ new Set([
    "overcast",
    "fog",
    "depositing rime fog",
    "light drizzle",
    "moderate drizzle",
    "dense drizzle",
    "slight rain",
    "moderate rain",
    "heavy rain",
    "slight snow",
    "moderate snow",
    "heavy snow",
    "rain showers",
    "strong rain showers",
    "violent rain showers",
    "thunderstorm",
    "atmospheric ambiguity"
  ]);
  if (!summary || !badWeather.has(summary)) {
    return [];
  }
  return [
    makeBaseNumberEntry(
      "6",
      `Base number 6: today's weather reads as ${summary}, so a smoothing digit is added to counter environmental turbulence.`,
      `\u57FA\u7840\u6570 6\uFF1A\u4ECA\u5929\u5929\u6C14\u504F${translateWeatherSummary(summary)}\uFF0C\u6240\u4EE5\u52A0\u4E00\u4E2A\u5E73\u6ED1\u6570\u5B57\u6765\u538B\u4F4F\u73AF\u5883\u566A\u58F0\u3002`
    ),
    makeBaseNumberEntry(
      "31415",
      "Base number 31415: messy weather makes the day feel stretched and unstable, like a number that keeps going.",
      "\u57FA\u7840\u6570 31415\uFF1A\u5929\u6C14\u8D8A\u4E71\uFF0C\u6574\u5929\u8D8A\u50CF\u4E00\u6761\u62D6\u957F\u7684\u66F2\u7EBF\uFF0C\u6240\u4EE5\u8FD9\u79CD\u201C\u5F80\u4E0B\u5EF6\u4F38\u201D\u7684\u6570\u5B57\u5C31\u5408\u7406\u3002"
    )
  ];
}
__name(deriveWeatherModifier, "deriveWeatherModifier");
function deriveContextModifier(contextKey) {
  const rules = {
    "changed reward": [
      makeBaseNumberEntry(
        "9",
        "Base number 9: changed reward usually implies longer settling time, so the seed should carry more endurance.",
        "\u57FA\u7840\u6570 9\uFF1A\u65E2\u7136\u6539\u4E86 reward\uFF0C\u901A\u5E38\u5C31\u610F\u5473\u7740\u9700\u8981\u66F4\u957F\u7684\u6536\u655B\u65F6\u95F4\uFF0Cseed \u8981\u66F4\u80FD\u625B\u3002"
      ),
      makeBaseNumberEntry(
        "3",
        "Base number 3: reward changes call for thinking three times before trusting the new shape of the objective.",
        "\u57FA\u7840\u6570 3\uFF1A\u6539\u4E86 reward \u4EE5\u540E\uFF0C\u66F4\u9700\u8981\u201C\u4E09\u601D\u800C\u540E\u884C\u201D\uFF0C\u4E0D\u8981\u592A\u65E9\u76F8\u4FE1\u65B0\u7684\u76EE\u6807\u5F62\u72B6\u3002"
      )
    ],
    "switched seed": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: once randomness is already moving, the oracle restores smoothness rather than adding more chaos.",
        "\u57FA\u7840\u6570 6\uFF1A\u65E2\u7136\u5DF2\u7ECF\u6362\u8FC7 seed\uFF0C\u968F\u673A\u6027\u5DF2\u7ECF\u5728\u6643\u4E86\uFF0C\u8FD9\u65F6\u5019\u66F4\u9700\u8981\u5F80\u201C\u987A\u201D\u4E0A\u6536\uFF0C\u800C\u4E0D\u662F\u7EE7\u7EED\u52A0\u4E71\u3002"
      )
    ],
    "didn't touch the code": [
      makeBaseNumberEntry(
        "8",
        "Base number 8: a stable codebase lets the oracle lean toward a cleaner upward digit.",
        "\u57FA\u7840\u6570 8\uFF1A\u65E2\u7136\u4EE3\u7801\u6CA1\u52A8\uFF0C\u5E95\u5C42\u7A33\u5B9A\u65F6\u66F4\u9002\u5408\u5F80\u4E0A\u884C\u7684\u6570\u5B57\u9760\u3002"
      )
    ],
    "added one more baseline": [
      makeBaseNumberEntry(
        "3",
        "Base number 3: adding another baseline is a 'think three times before acting' situation.",
        "\u57FA\u7840\u6570 3\uFF1A\u65E2\u7136\u53C8\u52A0\u4E86\u4E00\u4E2A baseline\uFF0C\u8FD9\u5176\u5B9E\u662F\u4E00\u4E2A\u201C\u4E09\u601D\u800C\u540E\u884C\u201D\u7684\u573A\u666F\u3002"
      ),
      makeBaseNumberEntry(
        "10000",
        "Base number 10000: more baselines mean the comparisons eventually need to be unified under one story.",
        "\u57FA\u7840\u6570 10000\uFF1Abaseline \u8D8A\u591A\uFF0C\u6700\u540E\u8D8A\u9700\u8981\u628A\u6BD4\u8F83\u5173\u7CFB\u7EDF\u4E00\u5230\u4E00\u4E2A\u6545\u4E8B\u91CC\u3002"
      )
    ],
    "changed optimizer at 2am": [
      makeBaseNumberEntry(
        "9",
        "Base number 9: a 2am optimizer change usually demands a longer and more stubborn seed.",
        "\u57FA\u7840\u6570 9\uFF1A\u51CC\u6668\u4E24\u70B9\u6539 optimizer\uFF0C\u901A\u5E38\u66F4\u9700\u8981\u4E00\u4E2A\u80FD\u786C\u625B\u7684 seed\u3002"
      ),
      makeBaseNumberEntry(
        "31415",
        "Base number 31415: late-night optimizer edits often make the loss curve feel endless.",
        "\u57FA\u7840\u6570 31415\uFF1A\u534A\u591C\u6539 optimizer \u4EE5\u540E\uFF0Closs curve \u5F80\u5F80\u4F1A\u51FA\u73B0\u4E00\u79CD\u201C\u6CA1\u5B8C\u6CA1\u4E86\u201D\u7684\u611F\u89C9\u3002"
      )
    ],
    "cleaned the data vaguely": [
      makeBaseNumberEntry(
        "8",
        "Base number 8: vaguely cleaned data calls for an accumulation digit to counter soft uncertainty in the inputs.",
        "\u57FA\u7840\u6570 8\uFF1A\u6570\u636E\u6E05\u7406\u5F97\u6709\u70B9\u6A21\u7CCA\uFF0C\u6240\u4EE5\u7528\u7D2F\u79EF\u578B\u6570\u5B57\u53BB\u538B\u8F93\u5165\u7AEF\u90A3\u79CD\u677E\u6563\u4E0D\u786E\u5B9A\u6027\u3002"
      ),
      makeBaseNumberEntry(
        "10000",
        "Base number 10000: the data story needs to be consolidated into one unified interpretation.",
        "\u57FA\u7840\u6570 10000\uFF1A\u8FD9\u8BF4\u660E\u6570\u636E\u53D9\u4E8B\u8FD8\u9700\u8981\u88AB\u6536\u62E2\u6210\u4E00\u4E2A\u7EDF\u4E00\u89E3\u91CA\u3002"
      )
    ],
    "rolled back half a commit": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: partial reversions call for a smoother stabilizing digit.",
        "\u57FA\u7840\u6570 6\uFF1A\u65E2\u7136\u53EA\u56DE\u6EDA\u4E86\u534A\u4E2A commit\uFF0C\u8FD9\u79CD\u534A\u64A4\u56DE\u72B6\u6001\u66F4\u9700\u8981\u4E00\u4E2A\u7A33\u4F4F\u5C40\u9762\u7684\u6570\u5B57\u3002"
      ),
      makeBaseNumberEntry(
        "1",
        "Base number 1: after a partial rollback, the next step should be direct and singular rather than fragmented.",
        "\u57FA\u7840\u6570 1\uFF1A\u534A\u56DE\u6EDA\u4EE5\u540E\uFF0C\u4E0B\u4E00\u6B65\u66F4\u9002\u5408\u5355\u70B9\u63A8\u8FDB\uFF0C\u800C\u4E0D\u662F\u7EE7\u7EED\u788E\u7740\u6539\u3002"
      )
    ]
  };
  return rules[contextKey] || [];
}
__name(deriveContextModifier, "deriveContextModifier");
function shouldBreakSymmetry(seed, payload) {
  if (payload.contextChoice !== "changed reward" && payload.importance !== "deadline tomorrow") {
    return false;
  }
  return hasRepeatedRun(seed) || isMirrored(seed) || hasTooManyRepeatedDigits(seed);
}
__name(shouldBreakSymmetry, "shouldBreakSymmetry");
function hasRepeatedRun(seed) {
  return /(\d)\1\1/.test(seed);
}
__name(hasRepeatedRun, "hasRepeatedRun");
function isMirrored(seed) {
  if (seed.length < 6 || seed.length % 2 !== 0) {
    return false;
  }
  const half = seed.length / 2;
  return seed.slice(0, half) === seed.slice(half);
}
__name(isMirrored, "isMirrored");
function hasTooManyRepeatedDigits(seed) {
  return new Set(seed).size <= Math.max(2, Math.floor(seed.length / 3));
}
__name(hasTooManyRepeatedDigits, "hasTooManyRepeatedDigits");
function digitalRoot(value) {
  const digits = String(value).replace(/\D/g, "");
  if (!digits) {
    return 8;
  }
  let sum = digits.split("").reduce((total, digit) => {
    return total + Number(digit);
  }, 0);
  while (sum > 9) {
    sum = String(sum).split("").reduce((total, digit) => {
      return total + Number(digit);
    }, 0);
  }
  return sum;
}
__name(digitalRoot, "digitalRoot");
function rootToLuckyDigit(root) {
  return ROOT_TO_LUCKY_DIGIT[root] || "8";
}
__name(rootToLuckyDigit, "rootToLuckyDigit");
function uniqueBaseNumberEntries(entries) {
  const seen = /* @__PURE__ */ new Set();
  const result = [];
  entries.forEach((entry) => {
    const normalized = String(entry?.value || "").replace(/\D/g, "");
    if (!normalized || seen.has(normalized)) {
      return;
    }
    seen.add(normalized);
    result.push({
      value: normalized,
      explanationEnglish: entry.explanationEnglish || "",
      explanationChinese: entry.explanationChinese || ""
    });
  });
  return result;
}
__name(uniqueBaseNumberEntries, "uniqueBaseNumberEntries");
function makeBaseNumberEntry(value, explanationEnglish, explanationChinese) {
  return {
    value: String(value),
    explanationEnglish,
    explanationChinese
  };
}
__name(makeBaseNumberEntry, "makeBaseNumberEntry");
function deriveFixedBaseNumbers() {
  return [
    makeBaseNumberEntry(
      "42",
      "Base number 42: a cosmic lucky number that always stays in the bank.",
      "\u57FA\u7840\u6570 42\uFF1A\u4E00\u4E2A\u4F1A\u59CB\u7EC8\u4FDD\u7559\u5728\u6570\u6C60\u91CC\u7684\u5B87\u5B99\u5E78\u8FD0\u6570\u3002"
    )
  ];
}
__name(deriveFixedBaseNumbers, "deriveFixedBaseNumbers");
function localizeBaseNumberBank(bank, language) {
  if (!bank || typeof bank !== "object") {
    return {
      fixed: [],
      date: [],
      birthday: [],
      importance: [],
      weather: [],
      context: []
    };
  }
  const localizeEntries = /* @__PURE__ */ __name((entries) => {
    return Array.isArray(entries) ? entries.map((entry) => {
      return {
        value: entry.value,
        explanation: language === "chinese" ? entry.explanationChinese : entry.explanationEnglish
      };
    }) : [];
  }, "localizeEntries");
  return {
    fixed: localizeEntries(bank.fixed),
    date: localizeEntries(bank.date),
    birthday: localizeEntries(bank.birthday),
    importance: localizeEntries(bank.importance),
    weather: localizeEntries(bank.weather),
    context: localizeEntries(bank.context)
  };
}
__name(localizeBaseNumberBank, "localizeBaseNumberBank");
function parseIsoDate(value) {
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3])
  };
}
__name(parseIsoDate, "parseIsoDate");
function computeAgeInYears(birthDate, currentDate) {
  let age = currentDate.year - birthDate.year;
  const hadBirthdayThisYear = currentDate.month > birthDate.month || currentDate.month === birthDate.month && currentDate.day >= birthDate.day;
  if (!hadBirthdayThisYear) {
    age -= 1;
  }
  return Math.max(0, age);
}
__name(computeAgeInYears, "computeAgeInYears");
function computeDaysUntilNextBirthday(birthDate, currentDate) {
  const thisYearBirthday = toUtcDate(currentDate.year, birthDate.month, birthDate.day);
  const today = toUtcDate(currentDate.year, currentDate.month, currentDate.day);
  const nextBirthday = today <= thisYearBirthday ? thisYearBirthday : toUtcDate(currentDate.year + 1, birthDate.month, birthDate.day);
  return Math.max(0, Math.round((nextBirthday - today) / 864e5));
}
__name(computeDaysUntilNextBirthday, "computeDaysUntilNextBirthday");
function computeDaysSinceBirth(birthDate, currentDate) {
  const birth = toUtcDate(birthDate.year, birthDate.month, birthDate.day);
  const today = toUtcDate(currentDate.year, currentDate.month, currentDate.day);
  return Math.max(0, Math.round((today - birth) / 864e5));
}
__name(computeDaysSinceBirth, "computeDaysSinceBirth");
function toUtcDate(year, month, day) {
  return Date.UTC(year, Math.max(0, month - 1), day);
}
__name(toUtcDate, "toUtcDate");
function capitalizeWord(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}
__name(capitalizeWord, "capitalizeWord");
function translateMood(value) {
  const map = {
    calm: "\u5E73\u9759",
    "cautiously hopeful": "\u8C28\u614E\u4E50\u89C2",
    "deadline panic": "\u622A\u6B62\u524D\u614C\u5F20",
    overconfident: "\u8FC7\u5EA6\u81EA\u4FE1",
    "confused but committed": "\u56F0\u60D1\u4F46\u8FD8\u5728\u786C\u6491",
    "one email away from collapse": "\u518D\u6765\u4E00\u5C01\u90AE\u4EF6\u5C31\u8981\u5D29"
  };
  return map[value] || value;
}
__name(translateMood, "translateMood");
function translateWeatherSummary(summary) {
  const map = {
    "clear sky": "\u6674\u6717",
    "mainly clear": "\u57FA\u672C\u6674\u6717",
    "partly cloudy": "\u5C40\u90E8\u591A\u4E91",
    "overcast": "\u9634\u5929",
    "fog": "\u6709\u96FE",
    "depositing rime fog": "\u96FE\u6C14\u504F\u91CD",
    "light drizzle": "\u5C0F\u6BDB\u6BDB\u96E8",
    "moderate drizzle": "\u4E2D\u7B49\u6BDB\u6BDB\u96E8",
    "dense drizzle": "\u8F83\u5BC6\u6BDB\u6BDB\u96E8",
    "slight rain": "\u5C0F\u96E8",
    "moderate rain": "\u4E2D\u96E8",
    "heavy rain": "\u5927\u96E8",
    "slight snow": "\u5C0F\u96EA",
    "moderate snow": "\u4E2D\u96EA",
    "heavy snow": "\u5927\u96EA",
    "rain showers": "\u9635\u96E8",
    "strong rain showers": "\u5F3A\u9635\u96E8",
    "violent rain showers": "\u66B4\u70C8\u9635\u96E8",
    "thunderstorm": "\u96F7\u66B4",
    "atmospheric ambiguity": "\u6C14\u573A\u4E0D\u660E"
  };
  return map[summary] || summary;
}
__name(translateWeatherSummary, "translateWeatherSummary");
async function enforceIpRateLimits(request, env) {
  const ip = getClientIp(request);
  if (!ip) {
    return null;
  }
  const dailyLimitResult = await enforceDailyQuota(env, ip, request);
  if (dailyLimitResult) {
    return dailyLimitResult;
  }
  return applyRateLimit(env.IP_RATE_LIMITER, ip, 60, request);
}
__name(enforceIpRateLimits, "enforceIpRateLimits");
async function enforceDailyQuota(env, ip, request) {
  if (!env.IP_DAILY_QUOTA || typeof env.IP_DAILY_QUOTA.idFromName !== "function") {
    return null;
  }
  try {
    const stub = env.IP_DAILY_QUOTA.get(env.IP_DAILY_QUOTA.idFromName(ip));
    const response = await stub.fetch("https://quota.internal/consume", {
      method: "POST",
      headers: {
        "content-type": "application/json"
      },
      body: JSON.stringify({ limit: 120 })
    });
    if (!response.ok) {
      return null;
    }
    const payload = await response.json();
    if (payload?.success) {
      return null;
    }
    const retryAfter = clampInteger(payload?.retryAfter, 86400, 60, 86400);
    return json(
      {
        error: "rate_limited",
        userMessage: "The oracle has reached today's divination quota. Try again later."
      },
      429,
      {
        "retry-after": String(retryAfter)
      },
      request
    );
  } catch (error) {
    console.error("Daily quota check failed", error);
    return null;
  }
}
__name(enforceDailyQuota, "enforceDailyQuota");
async function applyRateLimit(binding, key, retryAfterSeconds, request = null) {
  if (!binding || typeof binding.limit !== "function") {
    return null;
  }
  const { success } = await binding.limit({ key });
  if (success) {
    return null;
  }
  return json(
    {
      error: "rate_limited",
      userMessage: "Too many consultations in too little time. Let the omens settle first."
    },
    429,
    {
      "retry-after": String(retryAfterSeconds)
    },
    request
  );
}
__name(applyRateLimit, "applyRateLimit");
function getClientIp(request) {
  const cfConnectingIp = request.headers.get("cf-connecting-ip");
  if (cfConnectingIp) {
    return cfConnectingIp.trim();
  }
  const forwardedFor = request.headers.get("x-forwarded-for");
  if (!forwardedFor) {
    return "";
  }
  return forwardedFor.split(",")[0]?.trim() || "";
}
__name(getClientIp, "getClientIp");
function clampInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }
  return Math.min(max, Math.max(min, parsed));
}
__name(clampInteger, "clampInteger");
function json(data, status = 200, extraHeaders = {}, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
      ...extraHeaders,
      ...corsHeaders(request)
    }
  });
}
__name(json, "json");
function corsHeaders(request) {
  const origin = request?.headers?.get("origin");
  const requestUrl = request ? new URL(request.url) : null;
  const sameOrigin = origin && requestUrl && origin === requestUrl.origin;
  return {
    ...sameOrigin ? { "access-control-allow-origin": origin } : {},
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type"
  };
}
__name(corsHeaders, "corsHeaders");
var IpDailyQuota = class {
  static {
    __name(this, "IpDailyQuota");
  }
  constructor(state) {
    this.state = state;
  }
  async fetch(request) {
    if (request.method !== "POST") {
      return new Response("Method not allowed", { status: 405 });
    }
    const body = await request.json().catch(() => {
      return {};
    });
    const limit = clampInteger(body?.limit, 120, 1, 1e4);
    const now = /* @__PURE__ */ new Date();
    const dayKey = now.toISOString().slice(0, 10);
    const currentDayKey = "current-day";
    const previousDay = await this.state.storage.get(currentDayKey);
    if (previousDay && previousDay !== dayKey) {
      await this.state.storage.delete(`count:${previousDay}`);
    }
    const countKey = `count:${dayKey}`;
    const currentCount = await this.state.storage.get(countKey) || 0;
    if (currentCount >= limit) {
      return quotaJson({
        success: false,
        retryAfter: secondsUntilNextUtcDay(now)
      });
    }
    await this.state.storage.put(currentDayKey, dayKey);
    await this.state.storage.put(countKey, currentCount + 1);
    return quotaJson({
      success: true,
      remaining: limit - currentCount - 1,
      retryAfter: secondsUntilNextUtcDay(now)
    });
  }
};
function secondsUntilNextUtcDay(now) {
  const nextMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0
  );
  return Math.max(60, Math.ceil((nextMidnightUtc - now.getTime()) / 1e3));
}
__name(secondsUntilNextUtcDay, "secondsUntilNextUtcDay");
function quotaJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8"
    }
  });
}
__name(quotaJson, "quotaJson");

// node_modules/wrangler/templates/middleware/middleware-ensure-req-body-drained.ts
var drainBody = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } finally {
    try {
      if (request.body !== null && !request.bodyUsed) {
        const reader = request.body.getReader();
        while (!(await reader.read()).done) {
        }
      }
    } catch (e) {
      console.error("Failed to drain the unused request body.", e);
    }
  }
}, "drainBody");
var middleware_ensure_req_body_drained_default = drainBody;

// node_modules/wrangler/templates/middleware/middleware-miniflare3-json-error.ts
function reduceError(e) {
  return {
    name: e?.name,
    message: e?.message ?? String(e),
    stack: e?.stack,
    cause: e?.cause === void 0 ? void 0 : reduceError(e.cause)
  };
}
__name(reduceError, "reduceError");
var jsonError = /* @__PURE__ */ __name(async (request, env, _ctx, middlewareCtx) => {
  try {
    return await middlewareCtx.next(request, env);
  } catch (e) {
    const error = reduceError(e);
    return Response.json(error, {
      status: 500,
      headers: { "MF-Experimental-Error-Stack": "true" }
    });
  }
}, "jsonError");
var middleware_miniflare3_json_error_default = jsonError;

// .wrangler/tmp/bundle-I0jJF5/middleware-insertion-facade.js
var __INTERNAL_WRANGLER_MIDDLEWARE__ = [
  middleware_ensure_req_body_drained_default,
  middleware_miniflare3_json_error_default
];
var middleware_insertion_facade_default = src_default;

// node_modules/wrangler/templates/middleware/common.ts
var __facade_middleware__ = [];
function __facade_register__(...args) {
  __facade_middleware__.push(...args.flat());
}
__name(__facade_register__, "__facade_register__");
function __facade_invokeChain__(request, env, ctx, dispatch, middlewareChain) {
  const [head, ...tail] = middlewareChain;
  const middlewareCtx = {
    dispatch,
    next(newRequest, newEnv) {
      return __facade_invokeChain__(newRequest, newEnv, ctx, dispatch, tail);
    }
  };
  return head(request, env, ctx, middlewareCtx);
}
__name(__facade_invokeChain__, "__facade_invokeChain__");
function __facade_invoke__(request, env, ctx, dispatch, finalMiddleware) {
  return __facade_invokeChain__(request, env, ctx, dispatch, [
    ...__facade_middleware__,
    finalMiddleware
  ]);
}
__name(__facade_invoke__, "__facade_invoke__");

// .wrangler/tmp/bundle-I0jJF5/middleware-loader.entry.ts
var __Facade_ScheduledController__ = class ___Facade_ScheduledController__ {
  constructor(scheduledTime, cron, noRetry) {
    this.scheduledTime = scheduledTime;
    this.cron = cron;
    this.#noRetry = noRetry;
  }
  static {
    __name(this, "__Facade_ScheduledController__");
  }
  #noRetry;
  noRetry() {
    if (!(this instanceof ___Facade_ScheduledController__)) {
      throw new TypeError("Illegal invocation");
    }
    this.#noRetry();
  }
};
function wrapExportedHandler(worker) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return worker;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  const fetchDispatcher = /* @__PURE__ */ __name(function(request, env, ctx) {
    if (worker.fetch === void 0) {
      throw new Error("Handler does not export a fetch() function.");
    }
    return worker.fetch(request, env, ctx);
  }, "fetchDispatcher");
  return {
    ...worker,
    fetch(request, env, ctx) {
      const dispatcher = /* @__PURE__ */ __name(function(type, init) {
        if (type === "scheduled" && worker.scheduled !== void 0) {
          const controller = new __Facade_ScheduledController__(
            Date.now(),
            init.cron ?? "",
            () => {
            }
          );
          return worker.scheduled(controller, env, ctx);
        }
      }, "dispatcher");
      return __facade_invoke__(request, env, ctx, dispatcher, fetchDispatcher);
    }
  };
}
__name(wrapExportedHandler, "wrapExportedHandler");
function wrapWorkerEntrypoint(klass) {
  if (__INTERNAL_WRANGLER_MIDDLEWARE__ === void 0 || __INTERNAL_WRANGLER_MIDDLEWARE__.length === 0) {
    return klass;
  }
  for (const middleware of __INTERNAL_WRANGLER_MIDDLEWARE__) {
    __facade_register__(middleware);
  }
  return class extends klass {
    #fetchDispatcher = /* @__PURE__ */ __name((request, env, ctx) => {
      this.env = env;
      this.ctx = ctx;
      if (super.fetch === void 0) {
        throw new Error("Entrypoint class does not define a fetch() function.");
      }
      return super.fetch(request);
    }, "#fetchDispatcher");
    #dispatcher = /* @__PURE__ */ __name((type, init) => {
      if (type === "scheduled" && super.scheduled !== void 0) {
        const controller = new __Facade_ScheduledController__(
          Date.now(),
          init.cron ?? "",
          () => {
          }
        );
        return super.scheduled(controller);
      }
    }, "#dispatcher");
    fetch(request) {
      return __facade_invoke__(
        request,
        this.env,
        this.ctx,
        this.#dispatcher,
        this.#fetchDispatcher
      );
    }
  };
}
__name(wrapWorkerEntrypoint, "wrapWorkerEntrypoint");
var WRAPPED_ENTRY;
if (typeof middleware_insertion_facade_default === "object") {
  WRAPPED_ENTRY = wrapExportedHandler(middleware_insertion_facade_default);
} else if (typeof middleware_insertion_facade_default === "function") {
  WRAPPED_ENTRY = wrapWorkerEntrypoint(middleware_insertion_facade_default);
}
var middleware_loader_entry_default = WRAPPED_ENTRY;
export {
  IpDailyQuota,
  __INTERNAL_WRANGLER_MIDDLEWARE__,
  middleware_loader_entry_default as default
};
//# sourceMappingURL=index.js.map
