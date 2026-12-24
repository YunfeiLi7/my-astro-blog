// Xuzhou, Jiangsu. No visitor coordinates, local time zone or site theme are used.
const latitude = 34.26;
const longitude = 117.19;
const utcOffset = 8;
const minute = 60_000;
const degrees = Math.PI / 180;
const clamp = (value: number) => Math.min(1, Math.max(0, value));
const localDate = (time: number) => new Date(time + utcOffset * 60 * minute);
const seasons = ["winter", "spring", "summer", "autumn"] as const;

export function clockTime(minutes: number) {
  const pad = (value: number) => String(value).padStart(2, "0");
  return pad(Math.floor(minutes / 60)) + ":" + pad(minutes % 60);
}

export function gardenTime(time = Date.now()) {
  const now = localDate(time);
  const year = now.getUTCFullYear();
  const month = now.getUTCMonth();
  const minutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const start = Date.UTC(year, 0);
  const midnight = Date.UTC(year, month, now.getUTCDate());
  const season = seasons[Math.floor(((month + 1) % 12) / 3)];
  const firstMonth = month - ((month + 1) % 3);
  const first = Date.UTC(year, firstMonth);
  const progress = (now.getTime() - first) / (Date.UTC(year, firstMonth + 3) - first);
  const leaf = progress ** 2 * (3 - 2 * progress);
  const growth = season === "spring" ? leaf : season === "autumn" ? 1 - leaf : season === "summer" ? 1 : 0;

  // NOAA's noon approximation, including the 0.833° refraction/solar disc correction.
  // https://gml.noaa.gov/grad/solcalc/solareqns.PDF
  const g = 2 * Math.PI * (midnight - start) / (Date.UTC(year + 1, 0) - start);
  const { sin, cos } = Math;
  const equation = 229.18 * (0.000075 + 0.001868 * cos(g) - 0.032077 * sin(g)
    - 0.014615 * cos(2 * g) - 0.040849 * sin(2 * g));
  const declination = 0.006918 - 0.399912 * cos(g) + 0.070257 * sin(g)
    - 0.006758 * cos(2 * g) + 0.000907 * sin(2 * g) - 0.002697 * cos(3 * g) + 0.00148 * sin(3 * g);
  const noon = 720 + 60 * utcOffset - 4 * longitude - equation;
  const a = sin(latitude * degrees) * sin(declination);
  const b = cos(latitude * degrees) * cos(declination);
  const halfDay = 4 * Math.acos((sin(-0.833 * degrees) - a) / b) / degrees;
  const sunrise = Math.round(noon - halfDay);
  const sunset = Math.round(noon + halfDay);
  const light = minutes >= sunrise && minutes < sunset ? "day" : "night";
  const elevation = Math.asin(a + b * cos((minutes - noon) * degrees / 4)) / degrees;
  const phase = elevation > -6 && elevation < 13 ? (minutes < noon ? "dawn" : "dusk") : light;

  return { now, minutes, season, growth, sunrise, sunset, light, phase, elevation, beforeNoon: minutes < noon } as const;
}

// https://open-meteo.com/en/docs#weathervariables
const codes = {
  clear: [0, 1],
  cloudy: [2, 3],
  fog: [45, 48],
  rain: [51, 53, 55, 56, 57, 61, 63, 65, 66, 67, 80, 81, 82, 95, 96, 97, 99],
  snow: [71, 73, 75, 77, 85, 86],
};
type Weather = keyof typeof codes;
export type Conditions = {
  weather: Weather;
  code: number;
  temperature: number;
  wind: number;
  direction: number;
  clouds: number;
  radiation: number;
  precipitation: number;
  time: number;
  cached: boolean;
};

const url = "https://api.open-meteo.com/v1/forecast"
  + `?latitude=${latitude}&longitude=${longitude}&timezone=Asia%2FShanghai`
  + "&current=weather_code,temperature_2m,wind_speed_10m,wind_direction_10m,cloud_cover,precipitation,shortwave_radiation"
  + "&wind_speed_unit=ms&timeformat=unixtime&forecast_days=1";
const cacheKey = "garden.xuzhou.v1";
const refresh = 15 * minute;
const maxAge = 45 * minute;
let pending: Promise<Conditions | null> | undefined;
let retryAfter = 0;
let current: Conditions | null = null;

// Validate both the web response and any persisted copy. A missing numeric value
// means this sample is unavailable, not a reading of zero.
function parse(sample: Record<string, number>, cached: boolean): Conditions | null {
  const { weather_code: code, temperature_2m: temperature, wind_speed_10m: wind,
    wind_direction_10m: direction, cloud_cover, shortwave_radiation: radiation, precipitation, time } = sample;
  const weather = (Object.keys(codes) as Weather[]).find(name => codes[name].includes(code));
  if (!weather || ![temperature, wind, direction, cloud_cover, radiation, precipitation, time].every(Number.isFinite)
    || wind < 0 || direction < 0 || direction > 360 || cloud_cover < 0 || cloud_cover > 100
    || precipitation < 0 || radiation < 0 || hasExpired(time * 1000)) return null;
  return { weather, code, temperature, wind, direction, clouds: cloud_cover / 100,
    radiation, precipitation, time: time * 1000, cached };
}

async function fetchConditions() {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6500);
  try {
    const response = await fetch(url, {
      signal: controller.signal, referrerPolicy: "no-referrer", credentials: "omit",
    });
    if (!response.ok) throw new Error("Weather unavailable");
    const sample = (await response.json()).current;
    const result = parse(sample, false);
    if (!result) throw new Error("Invalid weather sample");
    current = result;
    try { localStorage.setItem(cacheKey, JSON.stringify(sample)); } catch { /* Memory only. */ }
  } catch {
    retryAfter = Date.now() + 5 * minute;
    if (current) current = { ...current, cached: true };
  } finally {
    clearTimeout(timeout);
  }
  return validSample();
}

export function hasExpired(time: number) {
  return time > Date.now() + minute || Date.now() - time >= maxAge;
}

function validSample() {
  if (current && hasExpired(current.time)) current = null;
  return current;
}

// The clock and moving layers share one request. The model updates every 15 min.
export async function getConditions(): Promise<Conditions | null> {
  if (!validSample()) {
    try { current = parse(JSON.parse(localStorage.getItem(cacheKey) ?? "{}"), true); } catch { /* Storage disabled. */ }
  }
  if ((current && Date.now() - current.time < refresh) || Date.now() < retryAfter) return current;
  pending ??= fetchConditions().finally(() => { pending = undefined; });
  return pending;
}

export function lighting(sky: ReturnType<typeof gardenTime>, sample: Conditions | null) {
  const { elevation, light, growth } = sky;
  const altitude = clamp(Math.sin(elevation * degrees));
  const clouds = sample?.clouds ?? 0;
  const sun = light === "night" ? 0 : sample ? clamp(sample.radiation / 1000) : altitude;
  const twilight = clamp(1 - Math.abs(elevation - 2) / 12) * (1 - 0.7 * clouds);
  const fog = sample?.weather === "fog";
  const brightness = light === "night" ? 0.96 + 0.17 * twilight
    : 0.78 + 0.14 * Math.sqrt(altitude) + 0.14 * Math.sqrt(sun) - 0.04 * clouds;
  const saturation = 0.95 + growth * 0.1 - 0.14 * clouds;
  return { sun, twilight, brightness, saturation, haze: fog ? 0.27 : clouds * 0.07 };
}
