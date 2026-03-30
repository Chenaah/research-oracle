const DEFAULT_MODEL = "@cf/meta/llama-3.2-3b-instruct";
const DEFAULT_MAX_OUTPUT_TOKENS = 760;
const MAX_FIELD_LENGTH = {
  experimentType: 120,
  importance: 120,
  contextChoice: 160,
  zodiacSign: 80,
  birthday: 32,
  mood: 80,
  outputLanguage: 32,
};

const ALLOWED_EXPERIMENT_TYPES = new Set([
  "train rl",
  "run sim",
  "collect data",
  "debug experiment",
  "launch ablation",
  "prep figures",
]);

const ALLOWED_IMPORTANCE = new Set([
  "just trying",
  "paper deadline",
  "deadline tomorrow",
  "advisor is waiting",
  "rebuttal energy",
]);

const ALLOWED_CONTEXT_CHOICES = new Set([
  "changed reward",
  "switched seed",
  "didn't touch the code",
  "added one more baseline",
  "changed optimizer at 2am",
  "cleaned the data vaguely",
  "rolled back half a commit",
]);

const ALLOWED_ZODIAC_SIGNS = new Set([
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
  "pisces",
]);

const ALLOWED_MOODS = new Set([
  "calm",
  "cautiously hopeful",
  "deadline panic",
  "overconfident",
  "confused but committed",
  "one email away from collapse",
]);

const ALLOWED_OUTPUT_LANGUAGES = new Set([
  "english",
  "chinese",
]);

const ROOT_TO_LUCKY_DIGIT = {
  0: "8",
  1: "1",
  2: "2",
  3: "3",
  4: "6",
  5: "8",
  6: "6",
  7: "9",
  8: "8",
  9: "9",
};

const ZODIAC_LUCKY_PAIRS = {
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
  unknown: "88",
};

const EXPERIMENT_DIGITS = {
  "train rl": "9",
  "run sim": "6",
  "collect data": "8",
  "debug experiment": "3",
  "launch ablation": "3",
  "prep figures": "2",
};

const MOOD_DIGITS = {
  calm: "6",
  "cautiously hopeful": "8",
  "deadline panic": "9",
  overconfident: "3",
  "confused but committed": "2",
  "one email away from collapse": "6",
};

const SYSTEM_PROMPT = [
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
  "If the requested output language is english, explanation and suggestion must be entirely in English.",
].join(" ");

export default {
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
          request,
        );
      }

      return handleOracle(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return new Response("Asset binding is not configured.", { status: 500 });
  },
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
          suggestion: buildFallbackSuggestion(payload, oracleRules),
        },
        signals,
        baseNumberBank: localizeBaseNumberBank(oracleRules.baseNumberBank, payload.outputLanguage),
        ruleTrace: payload.outputLanguage === "chinese" ? oracleRules.traceChinese : oracleRules.traceEnglish,
        model: "deterministic-rules",
        usage: null,
      },
      200,
      {},
      request,
    );
  } catch (error) {
    const details = error instanceof Error ? error.message : String(error);
    const remoteModeHint = details.includes("Binding AI needs to be run remotely")
      ? "Workers AI requires remote dev. Start Wrangler with --remote and make sure your Cloudflare account is set up."
      : null;

    return json(
      {
        error: "oracle_failed",
        userMessage: remoteModeHint || "Something went wrong while consulting the oracle.",
      },
      500,
      {},
      request,
    );
  }
}

function sanitizeOraclePayload(body) {
  const source = body && typeof body === "object" ? body : {};

  return {
    experimentType: normalizeExperimentType(source.experimentType),
    importance: normalizeImportance(source.importance),
    contextChoice: normalizeContextChoice(source.contextChoice),
    zodiacSign: normalizeZodiacSign(source.zodiacSign),
    birthday: normalizeBirthday(source.birthday),
    mood: normalizeMood(source.mood),
    outputLanguage: normalizeOutputLanguage(source.outputLanguage),
  };
}

function normalizeExperimentType(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.experimentType).toLowerCase();
  if (ALLOWED_EXPERIMENT_TYPES.has(normalized)) {
    return normalized;
  }
  return "train rl";
}

function normalizeImportance(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.importance).toLowerCase();
  if (ALLOWED_IMPORTANCE.has(normalized)) {
    return normalized;
  }
  return "paper deadline";
}

function normalizeContextChoice(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.contextChoice).toLowerCase();
  if (ALLOWED_CONTEXT_CHOICES.has(normalized)) {
    return normalized;
  }
  return "switched seed";
}

function normalizeZodiacSign(value) {
  const normalized = sanitizeField(value, MAX_FIELD_LENGTH.zodiacSign).toLowerCase();
  if (ALLOWED_ZODIAC_SIGNS.has(normalized)) {
    return normalized;
  }
  return "unknown";
}

function normalizeBirthday(value) {
  const birthday = sanitizeField(value, MAX_FIELD_LENGTH.birthday);
  return /^\d{4}-\d{2}-\d{2}$/.test(birthday) ? birthday : "";
}

function normalizeMood(value) {
  const mood = sanitizeField(value, MAX_FIELD_LENGTH.mood).toLowerCase();
  if (ALLOWED_MOODS.has(mood)) {
    return mood;
  }
  return "deadline panic";
}

function normalizeOutputLanguage(value) {
  const language = sanitizeField(value, MAX_FIELD_LENGTH.outputLanguage).toLowerCase();
  if (ALLOWED_OUTPUT_LANGUAGES.has(language)) {
    return language;
  }
  return "english";
}

function sanitizeField(value, maxLength) {
  if (typeof value !== "string") {
    return "";
  }
  return value.trim().slice(0, maxLength);
}

async function buildSignals(payload, request) {
  const now = new Date();
  const cf = request.cf || {};
  const timezone = typeof cf.timezone === "string" && cf.timezone.trim()
    ? cf.timezone.trim()
    : "UTC";
  const localDateParts = getLocalDateParts(now, timezone);
  const signalDeck = {
    localDate: formatLocalDate(now, timezone),
    localDateParts,
    mood: payload.mood,
    outputLanguage: payload.outputLanguage,
  };

  signalDeck.location = buildLocationSignal(cf, timezone);

  if (payload.zodiacSign !== "unknown") {
    signalDeck.zodiac = {
      sign: payload.zodiacSign,
      reading: buildZodiacReading(payload.zodiacSign),
    };
  }

  if (payload.birthday) {
    signalDeck.birthday = payload.birthday;
  }

  signalDeck.weather = await fetchLocationWeather(cf, timezone);

  return signalDeck;
}

function formatLocalDate(now, timezone) {
  return new Intl.DateTimeFormat("en-US", {
    dateStyle: "full",
    timeStyle: "short",
    timeZone: timezone,
  }).format(now);
}

function getLocalDateParts(now, timezone) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: timezone,
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map((part) => {
    return [part.type, part.value];
  }));

  return {
    year: Number(values.year || 0),
    month: Number(values.month || 0),
    day: Number(values.day || 0),
    hour: Number(values.hour || 0),
    minute: Number(values.minute || 0),
  };
}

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
    unknown: "The stars declined to comment.",
  };
  return readings[sign] || readings.unknown;
}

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
    label: bits.join(", ") || "Unknown location",
  };
}

async function fetchLocationWeather(cf, timezone) {
  const latitude = parseCoordinate(cf.latitude);
  const longitude = parseCoordinate(cf.longitude);

  if (latitude == null || longitude == null) {
    return {
      unavailable: true,
      note: "Local weather could not be resolved from the request.",
    };
  }

  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(latitude));
  url.searchParams.set("longitude", String(longitude));
  url.searchParams.set(
    "current",
    "temperature_2m,apparent_temperature,weather_code,wind_speed_10m,cloud_cover,precipitation",
  );
  url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,precipitation_probability_max");
  url.searchParams.set("timezone", timezone || "auto");
  url.searchParams.set("forecast_days", "1");

  try {
    const response = await fetch(url.toString(), {
      headers: {
        "user-agent": "research-oracle-worker/1.0",
      },
    });

    if (!response.ok) {
      return {
        unavailable: true,
        note: "Local weather could not be fetched today.",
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
      source: "Open-Meteo",
    };
  } catch {
    return {
      unavailable: true,
      note: "Local weather could not be fetched today.",
    };
  }
}

function parseCoordinate(value) {
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function formatNumber(value) {
  return Number.isFinite(Number(value)) ? Number(value) : null;
}

function weatherCodeLabel(code) {
  const labels = new Map([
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
    [95, "thunderstorm"],
  ]);
  return labels.get(Number(code)) || "atmospheric ambiguity";
}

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
  traceChinese.push(`日期基础数池：${dateBaseNumbers.map((entry) => entry.value).join("、")}。当前先把第一个日期数压缩成 ${dateDigit}，作为今天的起始锚点。`);

  const birthdayDigit = birthdayBaseNumbers.length
    ? rootToLuckyDigit(digitalRoot(birthdayBaseNumbers[0].value))
    : "8";
  seed += birthdayDigit;
  traceEnglish.push(payload.birthday
    ? `Birthday base-number bank: ${birthdayBaseNumbers.map((entry) => entry.value).join(", ")}. The oracle compresses the first birthday number to digit ${birthdayDigit} as the personal anchor.`
    : "No birthday was provided, so the birthday base-number bank is empty and the oracle uses 8 as the default personal anchor.");
  traceChinese.push(payload.birthday
    ? `生日基础数池：${birthdayBaseNumbers.map((entry) => entry.value).join("、")}。当前先把第一个生日数压缩成 ${birthdayDigit}，作为个人锚点。`
    : "没有提供生日，所以生日基础数池为空，这里先用 8 作为默认个人锚点。");

  const zodiacPair = ZODIAC_LUCKY_PAIRS[payload.zodiacSign] || ZODIAC_LUCKY_PAIRS.unknown;
  seed += zodiacPair;
  traceEnglish.push(payload.zodiacSign !== "unknown"
    ? `${capitalizeWord(payload.zodiacSign)} maps to lucky pair ${zodiacPair}, so the seed inherits that sign's preferred rhythm.`
    : `No zodiac sign was provided, so the oracle falls back to the neutral pair ${zodiacPair}.`);
  traceChinese.push(payload.zodiacSign !== "unknown"
    ? `你的星座对应幸运双数 ${zodiacPair}，所以 seed 需要带上这个节奏。`
    : `没有提供星座，所以这里退回到中性的双数 ${zodiacPair}。`);

  const experimentDigit = EXPERIMENT_DIGITS[payload.experimentType] || "8";
  seed += experimentDigit;
  traceEnglish.push(`${payload.experimentType} contributes digit ${experimentDigit}, because this experiment type wants that style of momentum.`);
  traceChinese.push(`${payload.experimentType} 对应数字 ${experimentDigit}，因为这一类实验更吃这种运势节奏。`);

  const moodDigit = MOOD_DIGITS[payload.mood] || "8";
  seed += moodDigit;
  traceEnglish.push(`${payload.mood} adds digit ${moodDigit}, so the seed reflects your current psychological pressure instead of pretending you are emotionally neutral.`);
  traceChinese.push(`你当前是“${translateMood(payload.mood)}”状态，所以再补一个 ${moodDigit}，让 seed 能反映当下情绪压力，而不是假装你现在很平稳。`);

  if (fixedEntries.length > 0) {
    traceEnglish.push(`Fixed base-number bank: ${fixedEntries.map((entry) => entry.value).join(", ")}. These numbers are always available for later selection.`);
    traceChinese.push(`固定基础数池：${fixedEntries.map((entry) => entry.value).join("、")}。这些数字会始终保留，供后续选择。`);
  }

  const importanceEntries = deriveImportanceModifier(payload.importance);
  if (importanceEntries.length > 0) {
    const anchor = importanceEntries[0];
    const anchorDigit = rootToLuckyDigit(digitalRoot(anchor.value));
    seed += anchorDigit;
    traceEnglish.push(`Importance bank: ${importanceEntries.map((entry) => entry.value).join(", ")}. The current seed path uses ${anchor.value} as the anchor and compresses it to digit ${anchorDigit}.`);
    traceChinese.push(`重要程度数池：${importanceEntries.map((entry) => entry.value).join("、")}。当前 seed 路径先取 ${anchor.value} 作为锚点，再压缩成数字 ${anchorDigit}。`);
  }

  const weatherEntries = deriveWeatherModifier(signals.weather?.summary || "");
  if (weatherEntries.length > 0) {
    const anchor = weatherEntries[0];
    const anchorDigit = rootToLuckyDigit(digitalRoot(anchor.value));
    seed += anchorDigit;
    traceEnglish.push(`Weather bank: ${weatherEntries.map((entry) => entry.value).join(", ")}. The current seed path uses ${anchor.value} as the weather anchor and compresses it to digit ${anchorDigit}.`);
    traceChinese.push(`天气数池：${weatherEntries.map((entry) => entry.value).join("、")}。当前 seed 路径先取 ${anchor.value} 作为天气锚点，再压缩成数字 ${anchorDigit}。`);
  }

  const contextEntries = deriveContextModifier(payload.contextChoice);
  if (contextEntries.length > 0) {
    const anchor = contextEntries[0];
    const anchorDigit = rootToLuckyDigit(digitalRoot(anchor.value));
    seed += anchorDigit;
    traceEnglish.push(`Context bank: ${contextEntries.map((entry) => entry.value).join(", ")}. The current seed path uses ${anchor.value} as the context anchor and compresses it to digit ${anchorDigit}.`);
    traceChinese.push(`上下文数池：${contextEntries.map((entry) => entry.value).join("、")}。当前 seed 路径先取 ${anchor.value} 作为上下文锚点，再压缩成数字 ${anchorDigit}。`);
  }

  if (shouldBreakSymmetry(seed, payload)) {
    seed += "9";
    traceEnglish.push("The current setup should avoid overly symmetric seeds, so the oracle adds a final 9 to break visual balance and push the run away from tidy local patterns.");
    traceChinese.push("这次不适合使用过于对称的 seed，所以最后再补一个 9，用来打破整齐感，避免落进太工整的局部模式。");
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
      context: contextEntries,
    },
  };
}

function buildFallbackExplanation(payload, signals, oracleRules) {
  if (payload.outputLanguage === "chinese") {
    return buildFallbackExplanationChinese(payload, signals, oracleRules);
  }

  return oracleRules.traceEnglish.slice(0, 4).map((line) => {
    return `Reasoning: ${line}`;
  }).join("\n");
}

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

function buildFallbackExplanationChinese(payload, signals, oracleRules) {
  return oracleRules.traceChinese.slice(0, 4).join("\n");
}

function buildFallbackSuggestionChinese(payload, oracleRules) {
  if (payload.importance === "deadline tomorrow" || payload.importance === "paper deadline") {
    return "先用这个 seed 跑第一轮，并锁定当前配置；在看到一条干净结果之前，不要继续扩 scope。";
  }

  if (payload.contextChoice === "changed reward" || payload.contextChoice === "changed optimizer at 2am") {
    return "先用这个 seed 重跑，再和上一个稳定配置做一次直接对比，然后再决定是否继续改动。";
  }

  return "先用这个 seed 跑一次，并把这次改了什么写清楚，再决定下一步。";
}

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
      explanationChinese: "本地完整日期，格式为 YYYYMMDD。",
    },
    {
      value: `${hour}${minute}`,
      explanationEnglish: "Current local time in HHmm form.",
      explanationChinese: "当前本地时间，格式为 HHmm。",
    },
    {
      value: `${month}${day}`,
      explanationEnglish: "Month and day only, keeping today's shorter seasonal marker.",
      explanationChinese: "只取月和日，保留当天更短的时令标记。",
    },
    {
      value: `${year.slice(2)}${month}${day}`,
      explanationEnglish: "Short date in YYMMDD form.",
      explanationChinese: "短日期形式，格式为 YYMMDD。",
    },
  ]);
}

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
    day: localDateParts?.day || 0,
  };

  const age = computeAgeInYears(birthDate, currentDate);
  const daysUntilBirthday = computeDaysUntilNextBirthday(birthDate, currentDate);
  const daysSinceBirth = computeDaysSinceBirth(birthDate, currentDate);
  const monthDay = `${String(birthDate.month).padStart(2, "0")}${String(birthDate.day).padStart(2, "0")}`;

  return uniqueBaseNumberEntries([
    {
      value: String(age),
      explanationEnglish: "Current age in full years.",
      explanationChinese: "当前周岁年龄。",
    },
    {
      value: String(daysUntilBirthday),
      explanationEnglish: "Number of days until the next birthday.",
      explanationChinese: "距离下一次生日还有多少天。",
    },
    {
      value: String(daysSinceBirth),
      explanationEnglish: "Total number of days since birth.",
      explanationChinese: "从出生到今天一共过了多少天。",
    },
    {
      value: monthDay,
      explanationEnglish: "Birthday month and day in MMDD form.",
      explanationChinese: "生日的月日部分，格式为 MMDD。",
    },
    {
      value: birthday.replace(/-/g, ""),
      explanationEnglish: "Full birthday in YYYYMMDD form.",
      explanationChinese: "完整生日，格式为 YYYYMMDD。",
    },
  ]);
}

function deriveImportanceModifier(importance) {
  const rules = {
    "deadline tomorrow": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: tomorrow-level deadline pressure wants a smooth-completion digit.",
        "基础数 6：既然是“明天截止”，就先要一个“顺下去”的数字。",
      ),
      makeBaseNumberEntry(
        "0",
        "Base number 0: this is a last-kick situation, like a final step right at the threshold.",
        "基础数 0：这是“临门一脚”的状态，已经到了门口，就差最后一下。",
      ),
      makeBaseNumberEntry(
        "10086",
        "Base number 10086: the situation calls for moving quickly and getting signal back fast.",
        "基础数 10086：这种情况强调要快，先把反馈尽快跑回来。",
      ),
    ],
    "paper deadline": [
      makeBaseNumberEntry(
        "8",
        "Base number 8: paper-deadline energy prefers an upward, outcome-facing digit.",
        "基础数 8：论文截止压力更适合往结果导向的数字上推。",
      ),
      makeBaseNumberEntry(
        "1",
        "Base number 1: this is a one-push phase, better handled in a single continuous burst.",
        "基础数 1：这是“一鼓作气”的阶段，更适合一口气往前推。",
      ),
    ],
    "advisor is waiting": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: when an advisor is waiting, the seed should favor smoother delivery over ornamental complexity.",
        "基础数 6：导师正在等结果时，seed 更该偏向顺利交付，而不是花里胡哨。",
      ),
      makeBaseNumberEntry(
        "1",
        "Base number 1: this is a one-shot reporting moment, so a direct number fits.",
        "基础数 1：这是一次性汇报时刻，所以更适合直接推进的数字。",
      ),
      makeBaseNumberEntry(
        "10000",
        "Base number 10000: the story needs to be unified into one clean line before being shown upward.",
        "基础数 10000：往上汇报前，需要先把故事线收拢成一个统一版本。",
      ),
    ],
    "rebuttal energy": [
      makeBaseNumberEntry(
        "9",
        "Base number 9: rebuttal mode rewards endurance and the ability to carry a run to completion.",
        "基础数 9：rebuttal 阶段更需要“顶住并跑到底”的数字。",
      ),
      makeBaseNumberEntry(
        "31415",
        "Base number 31415: the revision loop can feel endless, so a number with no clean ending fits that atmosphere.",
        "基础数 31415：修改循环像是没有尽头，所以这种带着“绵长感”的数字很贴切。",
      ),
      makeBaseNumberEntry(
        "602214076",
        "Base number 602214076: rebuttal sometimes requires an industrial quantity of luck, roughly one mole of it.",
        "基础数 602214076：rebuttal 有时需要工业级好运，差不多得来一摩尔。",
      ),
    ],
  };

  return rules[importance] || [];
}

function deriveWeatherModifier(summary) {
  const badWeather = new Set([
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
    "atmospheric ambiguity",
  ]);

  if (!summary || !badWeather.has(summary)) {
    return [];
  }

  return [
    makeBaseNumberEntry(
      "6",
      `Base number 6: today's weather reads as ${summary}, so a smoothing digit is added to counter environmental turbulence.`,
      `基础数 6：今天天气偏${translateWeatherSummary(summary)}，所以加一个平滑数字来压住环境噪声。`,
    ),
    makeBaseNumberEntry(
      "31415",
      "Base number 31415: messy weather makes the day feel stretched and unstable, like a number that keeps going.",
      "基础数 31415：天气越乱，整天越像一条拖长的曲线，所以这种“往下延伸”的数字就合理。",
    ),
  ];
}

function deriveContextModifier(contextKey) {
  const rules = {
    "changed reward": [
      makeBaseNumberEntry(
        "9",
        "Base number 9: changed reward usually implies longer settling time, so the seed should carry more endurance.",
        "基础数 9：既然改了 reward，通常就意味着需要更长的收敛时间，seed 要更能扛。",
      ),
      makeBaseNumberEntry(
        "3",
        "Base number 3: reward changes call for thinking three times before trusting the new shape of the objective.",
        "基础数 3：改了 reward 以后，更需要“三思而后行”，不要太早相信新的目标形状。",
      ),
    ],
    "switched seed": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: once randomness is already moving, the oracle restores smoothness rather than adding more chaos.",
        "基础数 6：既然已经换过 seed，随机性已经在晃了，这时候更需要往“顺”上收，而不是继续加乱。",
      ),
    ],
    "didn't touch the code": [
      makeBaseNumberEntry(
        "8",
        "Base number 8: a stable codebase lets the oracle lean toward a cleaner upward digit.",
        "基础数 8：既然代码没动，底层稳定时更适合往上行的数字靠。",
      ),
    ],
    "added one more baseline": [
      makeBaseNumberEntry(
        "3",
        "Base number 3: adding another baseline is a 'think three times before acting' situation.",
        "基础数 3：既然又加了一个 baseline，这其实是一个“三思而后行”的场景。",
      ),
      makeBaseNumberEntry(
        "10000",
        "Base number 10000: more baselines mean the comparisons eventually need to be unified under one story.",
        "基础数 10000：baseline 越多，最后越需要把比较关系统一到一个故事里。",
      ),
    ],
    "changed optimizer at 2am": [
      makeBaseNumberEntry(
        "9",
        "Base number 9: a 2am optimizer change usually demands a longer and more stubborn seed.",
        "基础数 9：凌晨两点改 optimizer，通常更需要一个能硬扛的 seed。",
      ),
      makeBaseNumberEntry(
        "31415",
        "Base number 31415: late-night optimizer edits often make the loss curve feel endless.",
        "基础数 31415：半夜改 optimizer 以后，loss curve 往往会出现一种“没完没了”的感觉。",
      ),
    ],
    "cleaned the data vaguely": [
      makeBaseNumberEntry(
        "8",
        "Base number 8: vaguely cleaned data calls for an accumulation digit to counter soft uncertainty in the inputs.",
        "基础数 8：数据清理得有点模糊，所以用累积型数字去压输入端那种松散不确定性。",
      ),
      makeBaseNumberEntry(
        "10000",
        "Base number 10000: the data story needs to be consolidated into one unified interpretation.",
        "基础数 10000：这说明数据叙事还需要被收拢成一个统一解释。",
      ),
    ],
    "rolled back half a commit": [
      makeBaseNumberEntry(
        "6",
        "Base number 6: partial reversions call for a smoother stabilizing digit.",
        "基础数 6：既然只回滚了半个 commit，这种半撤回状态更需要一个稳住局面的数字。",
      ),
      makeBaseNumberEntry(
        "1",
        "Base number 1: after a partial rollback, the next step should be direct and singular rather than fragmented.",
        "基础数 1：半回滚以后，下一步更适合单点推进，而不是继续碎着改。",
      ),
    ],
  };

  return rules[contextKey] || [];
}

function shouldBreakSymmetry(seed, payload) {
  if (payload.contextChoice !== "changed reward" && payload.importance !== "deadline tomorrow") {
    return false;
  }

  return hasRepeatedRun(seed) || isMirrored(seed) || hasTooManyRepeatedDigits(seed);
}

function hasRepeatedRun(seed) {
  return /(\d)\1\1/.test(seed);
}

function isMirrored(seed) {
  if (seed.length < 6 || seed.length % 2 !== 0) {
    return false;
  }

  const half = seed.length / 2;
  return seed.slice(0, half) === seed.slice(half);
}

function hasTooManyRepeatedDigits(seed) {
  return new Set(seed).size <= Math.max(2, Math.floor(seed.length / 3));
}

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

function rootToLuckyDigit(root) {
  return ROOT_TO_LUCKY_DIGIT[root] || "8";
}

function uniqueBaseNumberEntries(entries) {
  const seen = new Set();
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
      explanationChinese: entry.explanationChinese || "",
    });
  });

  return result;
}

function makeBaseNumberEntry(value, explanationEnglish, explanationChinese) {
  return {
    value: String(value),
    explanationEnglish,
    explanationChinese,
  };
}

function deriveFixedBaseNumbers() {
  return [
    makeBaseNumberEntry(
      "42",
      "Base number 42: a cosmic lucky number that always stays in the bank.",
      "基础数 42：一个会始终保留在数池里的宇宙幸运数。",
    ),
  ];
}

function localizeBaseNumberBank(bank, language) {
  if (!bank || typeof bank !== "object") {
    return {
      fixed: [],
      date: [],
      birthday: [],
      importance: [],
      weather: [],
      context: [],
    };
  }

  const localizeEntries = (entries) => {
    return Array.isArray(entries)
      ? entries.map((entry) => {
        return {
          value: entry.value,
          explanation: language === "chinese" ? entry.explanationChinese : entry.explanationEnglish,
        };
      })
      : [];
  };

  return {
    fixed: localizeEntries(bank.fixed),
    date: localizeEntries(bank.date),
    birthday: localizeEntries(bank.birthday),
    importance: localizeEntries(bank.importance),
    weather: localizeEntries(bank.weather),
    context: localizeEntries(bank.context),
  };
}

function parseIsoDate(value) {
  const match = String(value).match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) {
    return null;
  }

  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function computeAgeInYears(birthDate, currentDate) {
  let age = currentDate.year - birthDate.year;
  const hadBirthdayThisYear =
    currentDate.month > birthDate.month ||
    (currentDate.month === birthDate.month && currentDate.day >= birthDate.day);

  if (!hadBirthdayThisYear) {
    age -= 1;
  }

  return Math.max(0, age);
}

function computeDaysUntilNextBirthday(birthDate, currentDate) {
  const thisYearBirthday = toUtcDate(currentDate.year, birthDate.month, birthDate.day);
  const today = toUtcDate(currentDate.year, currentDate.month, currentDate.day);
  const nextBirthday = today <= thisYearBirthday
    ? thisYearBirthday
    : toUtcDate(currentDate.year + 1, birthDate.month, birthDate.day);

  return Math.max(0, Math.round((nextBirthday - today) / 86400000));
}

function computeDaysSinceBirth(birthDate, currentDate) {
  const birth = toUtcDate(birthDate.year, birthDate.month, birthDate.day);
  const today = toUtcDate(currentDate.year, currentDate.month, currentDate.day);
  return Math.max(0, Math.round((today - birth) / 86400000));
}

function toUtcDate(year, month, day) {
  return Date.UTC(year, Math.max(0, month - 1), day);
}

function capitalizeWord(value) {
  return value ? value.charAt(0).toUpperCase() + value.slice(1) : "";
}

function translateImportance(value) {
  const map = {
    "just trying": "当前只是试验阶段",
    "paper deadline": "论文截止压力",
    "deadline tomorrow": "明天就到截止时间",
    "advisor is waiting": "导师正在等结果",
    "rebuttal energy": "rebuttal阶段的高压状态",
  };

  return map[value] || value;
}

function translateMood(value) {
  const map = {
    calm: "平静",
    "cautiously hopeful": "谨慎乐观",
    "deadline panic": "截止前慌张",
    overconfident: "过度自信",
    "confused but committed": "困惑但还在硬撑",
    "one email away from collapse": "再来一封邮件就要崩",
  };

  return map[value] || value;
}

function translateZodiacVolatility(sign) {
  const map = {
    aries: "高波动",
    taurus: "稳定但固执",
    gemini: "双轨摆动",
    cancer: "防御型",
    leo: "高曝光",
    virgo: "精细校准型",
    libra: "平衡型",
    scorpio: "深波动",
    sagittarius: "扩张型",
    capricorn: "硬扛型",
    aquarius: "非典型",
    pisces: "弥散型",
  };

  return map[sign] || "不确定";
}

function translateWeatherSummary(summary) {
  const map = {
    "clear sky": "晴朗",
    "mainly clear": "基本晴朗",
    "partly cloudy": "局部多云",
    "overcast": "阴天",
    "fog": "有雾",
    "depositing rime fog": "雾气偏重",
    "light drizzle": "小毛毛雨",
    "moderate drizzle": "中等毛毛雨",
    "dense drizzle": "较密毛毛雨",
    "slight rain": "小雨",
    "moderate rain": "中雨",
    "heavy rain": "大雨",
    "slight snow": "小雪",
    "moderate snow": "中雪",
    "heavy snow": "大雪",
    "rain showers": "阵雨",
    "strong rain showers": "强阵雨",
    "violent rain showers": "暴烈阵雨",
    "thunderstorm": "雷暴",
    "atmospheric ambiguity": "气场不明",
  };

  return map[summary] || summary;
}


function zodiacVolatilityLabel(sign) {
  const labels = {
    aries: "high-volatility",
    taurus: "stable but stubborn",
    gemini: "dual-track",
    cancer: "protective",
    leo: "high-visibility",
    virgo: "precision-seeking",
    libra: "balancing",
    scorpio: "deep-variance",
    sagittarius: "scope-expanding",
    capricorn: "grinding",
    aquarius: "unconventional",
    pisces: "diffuse",
  };

  return labels[sign] || "uncertain";
}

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

async function enforceDailyQuota(env, ip, request) {
  if (!env.IP_DAILY_QUOTA || typeof env.IP_DAILY_QUOTA.idFromName !== "function") {
    return null;
  }

  try {
    const stub = env.IP_DAILY_QUOTA.get(env.IP_DAILY_QUOTA.idFromName(ip));
    const response = await stub.fetch("https://quota.internal/consume", {
      method: "POST",
      headers: {
        "content-type": "application/json",
      },
      body: JSON.stringify({ limit: 120 }),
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
        userMessage: "The oracle has reached today's divination quota. Try again later.",
      },
      429,
      {
        "retry-after": String(retryAfter),
      },
      request,
    );
  } catch (error) {
    console.error("Daily quota check failed", error);
    return null;
  }
}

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
      userMessage: "Too many consultations in too little time. Let the omens settle first.",
    },
    429,
    {
      "retry-after": String(retryAfterSeconds),
    },
    request,
  );
}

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

function parseModelResponse(text) {
  const parsedJson = parseJsonResponse(text);
  if (parsedJson) {
    return parsedJson;
  }

  return parseSections(text);
}

function parseJsonResponse(text) {
  const direct = parseJsonCandidate(text);
  if (direct) {
    return normalizeOutputs(direct);
  }

  const embedded = text.match(/\{[\s\S]*\}/);
  if (!embedded) {
    return null;
  }

  const extracted = parseJsonCandidate(embedded[0]);
  if (!extracted) {
    return extractJsonLikeFields(embedded[0]);
  }

  return normalizeOutputs(extracted);
}

function parseJsonCandidate(text) {
  const direct = safeJsonParse(text);
  if (direct) {
    return direct;
  }

  const repaired = repairJsonLikeString(text);
  if (!repaired || repaired === text) {
    return null;
  }

  return safeJsonParse(repaired);
}

function safeJsonParse(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function repairJsonLikeString(text) {
  if (typeof text !== "string" || !text.trim()) {
    return "";
  }

  return text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .replace(/([{,]\s*)([A-Za-z_][A-Za-z0-9_]*)(\s*:)/g, '$1"$2"$3')
    .replace(/,\s*([}\]])/g, "$1");
}

function extractJsonLikeFields(text) {
  const luckySeed = extractJsonLikeField(text, "luckySeed");
  const explanation = extractJsonLikeField(text, "explanation");
  const suggestion = extractJsonLikeField(text, "suggestion");

  if (!luckySeed && !explanation && !suggestion) {
    return null;
  }

  return { luckySeed, explanation, suggestion };
}

function extractJsonLikeField(text, key) {
  const escapedKey = escapeRegExp(key);
  const pattern = new RegExp(
    `"${escapedKey}"\\s*:\\s*"([\\s\\S]*?)"(?=\\s*,\\s*(?:"?[A-Za-z_][A-Za-z0-9_]*"?\\s*:)|\\s*})|${escapedKey}"?\\s*:\\s*"([\\s\\S]*?)"(?=\\s*,\\s*(?:"?[A-Za-z_][A-Za-z0-9_]*"?\\s*:)|\\s*})`,
  );
  const match = text.match(pattern);
  const value = match?.[1] ?? match?.[2] ?? "";
  return value.replace(/\\"/g, '"').trim();
}

function normalizeOutputs(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  return {
    luckySeed: normalizeLuckySeed(value.luckySeed),
    explanation: normalizeOutputField(value.explanation),
    suggestion: normalizeOutputField(value.suggestion),
  };
}

function normalizeOutputField(value) {
  return typeof value === "string" ? value.trim() : "";
}

function normalizeLuckySeed(value) {
  const digits = typeof value === "string"
    ? value.match(/\d{3,}/)?.[0]
    : typeof value === "number"
      ? String(Math.trunc(value))
      : "";
  return digits || "";
}

function extractResponseText(response) {
  if (typeof response === "string") {
    return response.trim();
  }

  if (!response || typeof response !== "object") {
    return "";
  }

  if (typeof response.text === "string") {
    return response.text.trim();
  }

  return "";
}

function didHitLengthLimit(result) {
  if (!result || typeof result !== "object" || !Array.isArray(result.choices)) {
    return false;
  }

  return result.choices.some((choice) => {
    return choice?.finish_reason === "length";
  });
}

function parseSections(text) {
  return {
    luckySeed: extractSection(text, "LUCKY_SEED", ["Lucky Seed", "Seed"]),
    explanation: extractSection(text, "EXPLANATION", ["Explanation", "Why This Seed"]),
    suggestion: extractSection(text, "SUGGESTION", ["Suggestion", "Suggested Action", "Next Step"]),
  };
}

function extractSection(text, tag, headings) {
  const tagged = extractTag(text, tag);
  if (tagged) {
    return tagged;
  }

  return extractHeadingSection(text, headings);
}

function extractTag(text, tag) {
  const pattern = new RegExp(`<<${tag}>>\\s*([\\s\\S]*?)(?=\\n<<[A-Z_]+>>|$)`);
  const match = text.match(pattern);
  return match ? match[1].trim() : "";
}

function extractHeadingSection(text, headings) {
  for (const heading of headings) {
    const escaped = escapeRegExp(heading);
    const pattern = new RegExp(
      String.raw`(?:^|\n)\s*(?:\*\*|##?\s*)?${escaped}(?:\*\*)?\s*:?\s*\n?([\s\S]*?)(?=\n\s*(?:\*\*|##?\s*)?(?:Lucky Seed|Seed|Explanation|Why This Seed|Suggestion|Suggested Action|Next Step)(?:\*\*)?\s*:?\s*(?:\n|$)|$)`,
      "i",
    );
    const match = text.match(pattern);
    if (match?.[1]?.trim()) {
      return match[1].trim();
    }
  }

  return "";
}

function serializeForDisplay(value) {
  if (typeof value === "string") {
    return value;
  }

  if (value == null) {
    return "";
  }

  try {
    return JSON.stringify(value, null, 2);
  } catch {
    return String(value);
  }
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function clampInteger(value, fallback, min, max) {
  const parsed = Number.parseInt(String(value ?? ""), 10);
  if (!Number.isFinite(parsed)) {
    return fallback;
  }

  return Math.min(max, Math.max(min, parsed));
}

function json(data, status = 200, extraHeaders = {}, request = null) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "x-content-type-options": "nosniff",
      "cache-control": "no-store",
      ...extraHeaders,
      ...corsHeaders(request),
    },
  });
}

function corsHeaders(request) {
  const origin = request?.headers?.get("origin");
  const requestUrl = request ? new URL(request.url) : null;
  const sameOrigin = origin && requestUrl && origin === requestUrl.origin;

  return {
    ...(sameOrigin ? { "access-control-allow-origin": origin } : {}),
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type",
  };
}

export class IpDailyQuota {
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

    const limit = clampInteger(body?.limit, 120, 1, 10000);
    const now = new Date();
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
        retryAfter: secondsUntilNextUtcDay(now),
      });
    }

    await this.state.storage.put(currentDayKey, dayKey);
    await this.state.storage.put(countKey, currentCount + 1);

    return quotaJson({
      success: true,
      remaining: limit - currentCount - 1,
      retryAfter: secondsUntilNextUtcDay(now),
    });
  }
}

function secondsUntilNextUtcDay(now) {
  const nextMidnightUtc = Date.UTC(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate() + 1,
    0,
    0,
    0,
    0,
  );
  return Math.max(60, Math.ceil((nextMidnightUtc - now.getTime()) / 1000));
}

function quotaJson(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
    },
  });
}
