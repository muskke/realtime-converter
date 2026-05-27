import React, { useEffect, useMemo, useState } from "react";

/**
 * RealtimeConverter.jsx
 *
 * 功能：
 * - 法币汇率：Frankfurter API，无 API key。
 * - 加密货币价格：CoinGecko public API，无 API key 可用于原型验证。
 * - 实时气象量：Open-Meteo Geocoding + Forecast API，无 API key。
 * - 常规单位：本地公式换算。
 *
 * 生产建议：
 * - 若请求量较大，把第三方 API 放到 Cloudflare Worker / Pages Function 代理层。
 * - 法币免费接口适合展示/估算，不适合作为交易、清结算、支付的最终报价。
 */

const FIAT_CURRENCIES = [
  "USD", "CNY", "EUR", "GBP", "JPY", "HKD", "TWD", "SGD", "AUD", "CAD",
  "CHF", "KRW", "THB", "MYR", "IDR", "INR", "PHP", "VND", "AED", "SAR",
  "NZD", "SEK", "NOK", "DKK", "PLN", "MXN", "BRL", "ZAR", "TRY"
];

const CRYPTO_ASSETS = [
  { id: "bitcoin", symbol: "BTC", name: "Bitcoin" },
  { id: "ethereum", symbol: "ETH", name: "Ethereum" },
  { id: "tether", symbol: "USDT", name: "Tether" },
  { id: "binancecoin", symbol: "BNB", name: "BNB" },
  { id: "solana", symbol: "SOL", name: "Solana" },
  { id: "ripple", symbol: "XRP", name: "XRP" },
  { id: "usd-coin", symbol: "USDC", name: "USD Coin" },
  { id: "dogecoin", symbol: "DOGE", name: "Dogecoin" },
  { id: "cardano", symbol: "ADA", name: "Cardano" },
  { id: "tron", symbol: "TRX", name: "TRON" }
];

const UNIT_GROUPS = {
  length: {
    label: "长度",
    units: {
      m: { label: "米 m", factor: 1 },
      km: { label: "千米 km", factor: 1000 },
      cm: { label: "厘米 cm", factor: 0.01 },
      mm: { label: "毫米 mm", factor: 0.001 },
      in: { label: "英寸 in", factor: 0.0254 },
      ft: { label: "英尺 ft", factor: 0.3048 },
      yd: { label: "码 yd", factor: 0.9144 },
      mi: { label: "英里 mi", factor: 1609.344 },
      nmi: { label: "海里 nmi", factor: 1852 }
    }
  },
  mass: {
    label: "重量/质量",
    units: {
      kg: { label: "千克 kg", factor: 1 },
      g: { label: "克 g", factor: 0.001 },
      mg: { label: "毫克 mg", factor: 0.000001 },
      t: { label: "公吨 t", factor: 1000 },
      lb: { label: "磅 lb", factor: 0.45359237 },
      oz: { label: "盎司 oz", factor: 0.028349523125 }
    }
  },
  area: {
    label: "面积",
    units: {
      m2: { label: "平方米 m²", factor: 1 },
      km2: { label: "平方千米 km²", factor: 1_000_000 },
      cm2: { label: "平方厘米 cm²", factor: 0.0001 },
      ha: { label: "公顷 ha", factor: 10_000 },
      acre: { label: "英亩 acre", factor: 4046.8564224 },
      ft2: { label: "平方英尺 ft²", factor: 0.09290304 }
    }
  },
  volume: {
    label: "体积/容量",
    units: {
      L: { label: "升 L", factor: 1 },
      mL: { label: "毫升 mL", factor: 0.001 },
      m3: { label: "立方米 m³", factor: 1000 },
      gal_us: { label: "美制加仑 gal", factor: 3.785411784 },
      qt_us: { label: "美制夸脱 qt", factor: 0.946352946 },
      cup_us: { label: "美制杯 cup", factor: 0.2365882365 },
      floz_us: { label: "美制液盎司 fl oz", factor: 0.0295735295625 }
    }
  },
  temperature: {
    label: "温度",
    units: {
      C: { label: "摄氏度 °C", toBase: (v) => v, fromBase: (v) => v },
      F: { label: "华氏度 °F", toBase: (v) => (v - 32) * 5 / 9, fromBase: (v) => v * 9 / 5 + 32 },
      K: { label: "开尔文 K", toBase: (v) => v - 273.15, fromBase: (v) => v + 273.15 }
    }
  },
  speed: {
    label: "速度/风速",
    units: {
      mps: { label: "米/秒 m/s", factor: 1 },
      kmh: { label: "千米/小时 km/h", factor: 1 / 3.6 },
      mph: { label: "英里/小时 mph", factor: 0.44704 },
      knot: { label: "节 knot", factor: 0.514444444 }
    }
  },
  pressure: {
    label: "气压/压力",
    units: {
      Pa: { label: "帕 Pa", factor: 1 },
      hPa: { label: "百帕 hPa", factor: 100 },
      kPa: { label: "千帕 kPa", factor: 1000 },
      bar: { label: "巴 bar", factor: 100000 },
      atm: { label: "标准大气压 atm", factor: 101325 },
      psi: { label: "磅/平方英寸 psi", factor: 6894.757293168 },
      inHg: { label: "英寸汞柱 inHg", factor: 3386.38815789 }
    }
  },
  energy: {
    label: "能量",
    units: {
      J: { label: "焦耳 J", factor: 1 },
      kJ: { label: "千焦 kJ", factor: 1000 },
      Wh: { label: "瓦时 Wh", factor: 3600 },
      kWh: { label: "千瓦时 kWh", factor: 3_600_000 },
      cal: { label: "卡 cal", factor: 4.184 },
      kcal: { label: "千卡 kcal", factor: 4184 },
      BTU: { label: "英热单位 BTU", factor: 1055.05585262 }
    }
  },
  power: {
    label: "功率",
    units: {
      W: { label: "瓦 W", factor: 1 },
      kW: { label: "千瓦 kW", factor: 1000 },
      hp_metric: { label: "公制马力 hp", factor: 735.49875 },
      hp_mechanical: { label: "机械马力 hp(I)", factor: 745.69987158227022 }
    }
  },
  data: {
    label: "数据大小（二进制）",
    units: {
      B: { label: "字节 B", factor: 1 },
      KiB: { label: "KiB", factor: 1024 },
      MiB: { label: "MiB", factor: 1024 ** 2 },
      GiB: { label: "GiB", factor: 1024 ** 3 },
      TiB: { label: "TiB", factor: 1024 ** 4 }
    }
  },
  time: {
    label: "时间",
    units: {
      s: { label: "秒 s", factor: 1 },
      min: { label: "分钟 min", factor: 60 },
      h: { label: "小时 h", factor: 3600 },
      d: { label: "天 d", factor: 86400 },
      wk: { label: "周 wk", factor: 604800 },
      yr: { label: "年 yr(365d)", factor: 31_536_000 }
    }
  }
};

const WEATHER_QUANTITIES = {
  temperature: {
    label: "当前温度",
    group: "temperature",
    apiKey: "temperature_2m",
    apiUnit: "C",
    defaultTo: "F"
  },
  wind: {
    label: "当前风速",
    group: "speed",
    apiKey: "wind_speed_10m",
    apiUnit: "kmh",
    defaultTo: "mph"
  },
  pressure: {
    label: "当前气压",
    group: "pressure",
    apiKey: "pressure_msl",
    apiUnit: "hPa",
    defaultTo: "psi"
  }
};

const CITY_ALIASES = {
  北京: "Beijing",
  上海: "Shanghai",
  广州: "Guangzhou",
  深圳: "Shenzhen",
  杭州: "Hangzhou",
  南京: "Nanjing",
  苏州: "Suzhou",
  成都: "Chengdu",
  重庆: "Chongqing",
  武汉: "Wuhan",
  西安: "Xi'an",
  天津: "Tianjin",
  青岛: "Qingdao",
  厦门: "Xiamen",
  香港: "Hong Kong",
  澳门: "Macau",
  台北: "Taipei",
  东京: "Tokyo",
  首尔: "Seoul",
  新加坡: "Singapore",
  纽约: "New York",
  洛杉矶: "Los Angeles",
  伦敦: "London",
  巴黎: "Paris"
};

function cityCandidates(input) {
  const trimmed = input.trim();
  const alias = CITY_ALIASES[trimmed];
  return Array.from(new Set([trimmed, alias].filter(Boolean)));
}

async function fetchJsonOrThrow(url, sourceName) {
  const response = await fetch(url.toString(), {
    headers: { Accept: "application/json" }
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    // Ignore non-JSON error body.
  }

  if (!response.ok || payload?.error) {
    const reason = payload?.reason || payload?.message || `HTTP ${response.status}`;
    throw new Error(`${sourceName} 请求失败：${reason}`);
  }

  return payload;
}

function cnTime(ts = Date.now()) {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  }).format(new Date(ts));
}

function formatNumber(value, maxDigits = 8) {
  if (value === null || value === undefined || Number.isNaN(Number(value))) return "—";
  const n = Number(value);
  if (Math.abs(n) >= 1e12 || (Math.abs(n) > 0 && Math.abs(n) < 1e-7)) {
    return n.toExponential(6);
  }
  return new Intl.NumberFormat("zh-CN", { maximumFractionDigits: maxDigits }).format(n);
}

function unitKeys(groupKey) {
  return Object.keys(UNIT_GROUPS[groupKey].units);
}

function convertUnit(value, groupKey, fromUnit, toUnit) {
  const group = UNIT_GROUPS[groupKey];
  const from = group.units[fromUnit];
  const to = group.units[toUnit];
  if (!from || !to) return null;

  const numericValue = Number(value);
  if (!Number.isFinite(numericValue)) return null;

  if (from.toBase && to.fromBase) {
    return to.fromBase(from.toBase(numericValue));
  }

  return (numericValue * from.factor) / to.factor;
}

function classNames(...items) {
  return items.filter(Boolean).join(" ");
}

function SectionTitle({ title, subtitle }) {
  return (
    <div className="mb-5">
      <h2 className="text-xl font-semibold tracking-tight text-slate-950">{title}</h2>
      {subtitle ? <p className="mt-1 text-sm text-slate-500">{subtitle}</p> : null}
    </div>
  );
}

function Field({ label, children }) {
  return (
    <label className="block">
      <span className="mb-1.5 block text-sm font-medium text-slate-700">{label}</span>
      {children}
    </label>
  );
}

function Select({ value, onChange, children }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm shadow-sm outline-none transition focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
    >
      {children}
    </select>
  );
}

function Input({ value, onChange, type = "number", placeholder }) {
  return (
    <input
      type={type}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-2xl border border-slate-200 bg-white px-3 py-3 text-sm shadow-sm outline-none transition focus:border-slate-400 focus:ring-4 focus:ring-slate-100"
    />
  );
}

function Button({ children, onClick, disabled, variant = "primary" }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className={classNames(
        "rounded-2xl px-4 py-3 text-sm font-semibold shadow-sm transition disabled:cursor-not-allowed disabled:opacity-60",
        variant === "primary"
          ? "bg-slate-950 text-white hover:bg-slate-800"
          : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
      )}
    >
      {children}
    </button>
  );
}

function ResultCard({ title, result, meta, error, loading }) {
  return (
    <div className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="text-sm font-medium text-slate-500">{title}</div>
      <div className="mt-3 min-h-12 text-3xl font-bold tracking-tight text-slate-950">
        {loading ? "换算中…" : result}
      </div>
      {meta ? <div className="mt-3 text-xs leading-5 text-slate-500">{meta}</div> : null}
      {error ? <div className="mt-3 rounded-2xl bg-red-50 p-3 text-sm text-red-700">{error}</div> : null}
    </div>
  );
}

export default function RealtimeConverter() {
  const [tab, setTab] = useState("fiat");
  const [autoRefresh, setAutoRefresh] = useState(true);

  const [fiatAmount, setFiatAmount] = useState("100");
  const [fiatFrom, setFiatFrom] = useState("USD");
  const [fiatTo, setFiatTo] = useState("CNY");
  const [fiatRate, setFiatRate] = useState(null);
  const [fiatDate, setFiatDate] = useState(null);
  const [fiatLoading, setFiatLoading] = useState(false);
  const [fiatError, setFiatError] = useState("");

  const [cryptoAmount, setCryptoAmount] = useState("1");
  const [cryptoId, setCryptoId] = useState("bitcoin");
  const [cryptoVs, setCryptoVs] = useState("usd");
  const [cryptoDirection, setCryptoDirection] = useState("coinToFiat");
  const [cryptoPrice, setCryptoPrice] = useState(null);
  const [cryptoUpdatedAt, setCryptoUpdatedAt] = useState(null);
  const [cryptoLoading, setCryptoLoading] = useState(false);
  const [cryptoError, setCryptoError] = useState("");

  const [unitAmount, setUnitAmount] = useState("1");
  const [unitGroup, setUnitGroup] = useState("length");
  const [unitFrom, setUnitFrom] = useState("m");
  const [unitTo, setUnitTo] = useState("ft");

  const [city, setCity] = useState("Shanghai");
  const [weatherQuantity, setWeatherQuantity] = useState("temperature");
  const [weatherFrom, setWeatherFrom] = useState("C");
  const [weatherTo, setWeatherTo] = useState("F");
  const [weatherAmount, setWeatherAmount] = useState("");
  const [weatherPlace, setWeatherPlace] = useState(null);
  const [weatherFetchedAt, setWeatherFetchedAt] = useState(null);
  const [weatherLoading, setWeatherLoading] = useState(false);
  const [weatherError, setWeatherError] = useState("");
  const [weatherDebug, setWeatherDebug] = useState(null);

  const tabs = [
    { key: "fiat", label: "法币汇率" },
    { key: "crypto", label: "加密货币" },
    { key: "unit", label: "常规单位" },
    { key: "weather", label: "实时气象量" }
  ];

  async function fetchFiatRate() {
    setFiatError("");
    if (fiatFrom === fiatTo) {
      setFiatRate(1);
      setFiatDate(cnTime());
      return;
    }

    setFiatLoading(true);
    try {
      const url = `https://api.frankfurter.dev/v2/rate/${encodeURIComponent(fiatFrom)}/${encodeURIComponent(fiatTo)}`;
      const data = await fetchJsonOrThrow(new URL(url), "Frankfurter");
      if (!Number.isFinite(Number(data.rate))) throw new Error("接口返回中没有可用汇率。");
      setFiatRate(Number(data.rate));
      setFiatDate(data.date || cnTime());
    } catch (err) {
      setFiatError(err?.message || "法币汇率获取失败。");
    } finally {
      setFiatLoading(false);
    }
  }

  async function fetchCryptoPrice() {
    setCryptoError("");
    setCryptoLoading(true);
    try {
      const url = new URL("https://api.coingecko.com/api/v3/simple/price");
      url.searchParams.set("ids", cryptoId);
      url.searchParams.set("vs_currencies", cryptoVs);
      url.searchParams.set("include_last_updated_at", "true");

      const data = await fetchJsonOrThrow(url, "CoinGecko");
      const price = data?.[cryptoId]?.[cryptoVs];
      if (!Number.isFinite(Number(price))) throw new Error("接口返回中没有可用价格。");
      setCryptoPrice(Number(price));
      setCryptoUpdatedAt(data?.[cryptoId]?.last_updated_at ? data[cryptoId].last_updated_at * 1000 : Date.now());
    } catch (err) {
      setCryptoError(err?.message || "加密货币价格获取失败。可能是免费接口限流，请稍后重试。");
    } finally {
      setCryptoLoading(false);
    }
  }

  async function fetchWeatherValue() {
    setWeatherError("");
    setWeatherDebug(null);

    const namesToTry = cityCandidates(city);
    if (namesToTry.length === 0) {
      setWeatherError("请输入城市名。例：上海、Shanghai、北京、Tokyo。");
      return;
    }

    setWeatherLoading(true);

    try {
      const attempts = [];
      let place = null;
      let matchedGeoUrl = "";

      for (const name of namesToTry) {
        for (const language of ["zh", "en"]) {
          const geoUrl = new URL("https://geocoding-api.open-meteo.com/v1/search");
          geoUrl.searchParams.set("name", name);
          geoUrl.searchParams.set("count", "5");
          geoUrl.searchParams.set("language", language);
          geoUrl.searchParams.set("format", "json");

          try {
            const geoData = await fetchJsonOrThrow(geoUrl, "Open-Meteo Geocoding");
            const result = geoData?.results?.[0];
            if (result) {
              place = result;
              matchedGeoUrl = geoUrl.toString();
              break;
            }
            attempts.push(`${name}/${language}: 无结果`);
          } catch (err) {
            attempts.push(`${name}/${language}: ${err?.message || "失败"}`);
          }
        }
        if (place) break;
      }

      if (!place) {
        throw new Error(`没有找到这个城市。已尝试：${attempts.join("；")}。建议输入英文城市名或拼音，例如 Shanghai、Beijing、Tokyo。`);
      }

      const forecastUrl = new URL("https://api.open-meteo.com/v1/forecast");
      forecastUrl.searchParams.set("latitude", String(place.latitude));
      forecastUrl.searchParams.set("longitude", String(place.longitude));
      forecastUrl.searchParams.set(
        "current",
        Object.values(WEATHER_QUANTITIES).map((item) => item.apiKey).join(",") + ",relative_humidity_2m"
      );
      forecastUrl.searchParams.set("timezone", "auto");
      forecastUrl.searchParams.set("forecast_days", "1");

      const forecast = await fetchJsonOrThrow(forecastUrl, "Open-Meteo Forecast");
      const current = forecast?.current;
      if (!current) {
        throw new Error(`Forecast 响应里没有 current 对象。返回字段：${Object.keys(forecast || {}).join(", ") || "空"}`);
      }

      const quantity = WEATHER_QUANTITIES[weatherQuantity];
      const value = Number(current?.[quantity.apiKey]);
      if (!Number.isFinite(value)) {
        throw new Error(`current 对象里没有可用字段 ${quantity.apiKey}。实际字段：${Object.keys(current).join(", ")}`);
      }

      setWeatherPlace({
        name: place.name,
        country: place.country,
        admin1: place.admin1,
        latitude: place.latitude,
        longitude: place.longitude,
        raw: current
      });
      setWeatherAmount(String(value));
      setWeatherFrom(quantity.apiUnit);
      setWeatherTo(quantity.defaultTo);
      setWeatherFetchedAt(current?.time || cnTime());
      setWeatherDebug({
        matchedGeoUrl,
        forecastUrl: forecastUrl.toString(),
        currentUnits: forecast?.current_units || {},
        current
      });
    } catch (err) {
      setWeatherError(err?.message || "天气实时数据获取失败。");
    } finally {
      setWeatherLoading(false);
    }
  }

  useEffect(() => {
    fetchFiatRate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fiatFrom, fiatTo]);

  useEffect(() => {
    fetchCryptoPrice();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cryptoId, cryptoVs]);

  useEffect(() => {
    const quantity = WEATHER_QUANTITIES[weatherQuantity];
    setWeatherFrom(quantity.apiUnit);
    setWeatherTo(quantity.defaultTo);
    if (weatherPlace?.raw?.[quantity.apiKey] !== undefined) {
      setWeatherAmount(String(weatherPlace.raw[quantity.apiKey]));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [weatherQuantity]);

  useEffect(() => {
    if (!autoRefresh) return;
    const id = window.setInterval(() => {
      if (tab === "fiat") fetchFiatRate();
      if (tab === "crypto") fetchCryptoPrice();
      if (tab === "weather" && weatherPlace) fetchWeatherValue();
    }, 60_000);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoRefresh, tab, fiatFrom, fiatTo, cryptoId, cryptoVs, weatherPlace, city, weatherQuantity]);

  const fiatResult = useMemo(() => {
    const amount = Number(fiatAmount);
    if (!Number.isFinite(amount) || fiatRate === null) return "—";
    return `${formatNumber(amount * fiatRate, 6)} ${fiatTo}`;
  }, [fiatAmount, fiatRate, fiatTo]);

  const cryptoAsset = useMemo(
    () => CRYPTO_ASSETS.find((item) => item.id === cryptoId) || CRYPTO_ASSETS[0],
    [cryptoId]
  );

  const cryptoResult = useMemo(() => {
    const amount = Number(cryptoAmount);
    if (!Number.isFinite(amount) || cryptoPrice === null) return "—";
    if (cryptoDirection === "coinToFiat") {
      return `${formatNumber(amount * cryptoPrice, 6)} ${cryptoVs.toUpperCase()}`;
    }
    return `${formatNumber(amount / cryptoPrice, 10)} ${cryptoAsset.symbol}`;
  }, [cryptoAmount, cryptoDirection, cryptoPrice, cryptoVs, cryptoAsset.symbol]);

  const unitResult = useMemo(() => {
    const converted = convertUnit(unitAmount, unitGroup, unitFrom, unitTo);
    return converted === null ? "—" : `${formatNumber(converted, 10)} ${unitTo}`;
  }, [unitAmount, unitGroup, unitFrom, unitTo]);

  const weatherGroup = WEATHER_QUANTITIES[weatherQuantity].group;
  const weatherResult = useMemo(() => {
    const converted = convertUnit(weatherAmount, weatherGroup, weatherFrom, weatherTo);
    return converted === null ? "—" : `${formatNumber(converted, 8)} ${weatherTo}`;
  }, [weatherAmount, weatherGroup, weatherFrom, weatherTo]);

  function changeUnitGroup(nextGroup) {
    setUnitGroup(nextGroup);
    const keys = unitKeys(nextGroup);
    setUnitFrom(keys[0]);
    setUnitTo(keys[1] || keys[0]);
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-900 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-5xl">
        <header className="mb-8 rounded-[2rem] bg-gradient-to-br from-white to-slate-100 p-6 shadow-sm ring-1 ring-slate-200 sm:p-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-end md:justify-between">
            <div>
              <p className="text-sm font-semibold text-slate-500">Realtime Converter</p>
              <h1 className="mt-2 text-3xl font-bold tracking-tight text-slate-950 sm:text-4xl">实时换算器</h1>
              <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-600">
                法币、加密货币、常规单位和具备实时性要求的天气量统一换算。常规单位本地计算；实时数据通过免费 API 获取。
              </p>
            </div>
            <label className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-sm font-medium text-slate-700 shadow-sm ring-1 ring-slate-200">
              <input
                type="checkbox"
                checked={autoRefresh}
                onChange={(e) => setAutoRefresh(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300"
              />
              每 60 秒自动刷新当前页
            </label>
          </div>
        </header>

        <div className="mb-6 flex flex-wrap gap-2 rounded-3xl bg-white p-2 shadow-sm ring-1 ring-slate-200">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={classNames(
                "rounded-2xl px-4 py-2.5 text-sm font-semibold transition",
                tab === item.key ? "bg-slate-950 text-white shadow-sm" : "text-slate-600 hover:bg-slate-100"
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === "fiat" && (
          <section className="grid gap-6 rounded-[2rem] bg-white p-5 shadow-sm ring-1 ring-slate-200 md:grid-cols-[1.2fr_0.8fr] sm:p-6">
            <div>
              <SectionTitle title="法币实时/最新汇率" subtitle="适合展示、记账、估算。若用于交易或支付结算，请接入带 SLA 的商业报价源。" />
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="金额">
                  <Input value={fiatAmount} onChange={setFiatAmount} />
                </Field>
                <Field label="从">
                  <Select value={fiatFrom} onChange={setFiatFrom}>
                    {FIAT_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
                  </Select>
                </Field>
                <Field label="到">
                  <Select value={fiatTo} onChange={setFiatTo}>
                    {FIAT_CURRENCIES.map((code) => <option key={code} value={code}>{code}</option>)}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={fetchFiatRate} disabled={fiatLoading}>刷新汇率</Button>
                <Button variant="secondary" onClick={() => { setFiatFrom(fiatTo); setFiatTo(fiatFrom); }}>互换币种</Button>
              </div>
            </div>
            <ResultCard
              title={`${fiatAmount || 0} ${fiatFrom} ≈`}
              result={fiatResult}
              loading={fiatLoading}
              error={fiatError}
              meta={fiatRate ? `汇率：1 ${fiatFrom} = ${formatNumber(fiatRate, 8)} ${fiatTo}；数据日期/时间：${fiatDate || "—"}` : "等待汇率数据"}
            />
          </section>
        )}

        {tab === "crypto" && (
          <section className="grid gap-6 rounded-[2rem] bg-white p-5 shadow-sm ring-1 ring-slate-200 md:grid-cols-[1.2fr_0.8fr] sm:p-6">
            <div>
              <SectionTitle title="加密货币实时价格换算" subtitle="免费公开接口可能限流；生产环境建议通过后端缓存 30–60 秒，避免前端直连暴露请求来源。" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="方向">
                  <Select value={cryptoDirection} onChange={setCryptoDirection}>
                    <option value="coinToFiat">币 → 法币</option>
                    <option value="fiatToCoin">法币 → 币</option>
                  </Select>
                </Field>
                <Field label="金额">
                  <Input value={cryptoAmount} onChange={setCryptoAmount} />
                </Field>
                <Field label="币种">
                  <Select value={cryptoId} onChange={setCryptoId}>
                    {CRYPTO_ASSETS.map((coin) => (
                      <option key={coin.id} value={coin.id}>{coin.symbol} — {coin.name}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="计价货币">
                  <Select value={cryptoVs} onChange={setCryptoVs}>
                    {["usd", "cny", "eur", "gbp", "jpy", "hkd", "krw", "aud", "cad", "sgd"].map((code) => (
                      <option key={code} value={code}>{code.toUpperCase()}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={fetchCryptoPrice} disabled={cryptoLoading}>刷新价格</Button>
                <Button variant="secondary" onClick={() => setCryptoDirection(cryptoDirection === "coinToFiat" ? "fiatToCoin" : "coinToFiat")}>切换方向</Button>
              </div>
            </div>
            <ResultCard
              title={cryptoDirection === "coinToFiat" ? `${cryptoAmount || 0} ${cryptoAsset.symbol} ≈` : `${cryptoAmount || 0} ${cryptoVs.toUpperCase()} ≈`}
              result={cryptoResult}
              loading={cryptoLoading}
              error={cryptoError}
              meta={cryptoPrice ? `价格：1 ${cryptoAsset.symbol} = ${formatNumber(cryptoPrice, 8)} ${cryptoVs.toUpperCase()}；更新时间：${cryptoUpdatedAt ? cnTime(cryptoUpdatedAt) : "—"}` : "等待价格数据"}
            />
          </section>
        )}

        {tab === "unit" && (
          <section className="grid gap-6 rounded-[2rem] bg-white p-5 shadow-sm ring-1 ring-slate-200 md:grid-cols-[1.2fr_0.8fr] sm:p-6">
            <div>
              <SectionTitle title="常规单位换算" subtitle="固定比例或公式类单位在本地计算，速度快且不依赖 API。" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="类别">
                  <Select value={unitGroup} onChange={changeUnitGroup}>
                    {Object.entries(UNIT_GROUPS).map(([key, group]) => (
                      <option key={key} value={key}>{group.label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="金额/数值">
                  <Input value={unitAmount} onChange={setUnitAmount} />
                </Field>
                <Field label="从">
                  <Select value={unitFrom} onChange={setUnitFrom}>
                    {unitKeys(unitGroup).map((key) => (
                      <option key={key} value={key}>{UNIT_GROUPS[unitGroup].units[key].label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="到">
                  <Select value={unitTo} onChange={setUnitTo}>
                    {unitKeys(unitGroup).map((key) => (
                      <option key={key} value={key}>{UNIT_GROUPS[unitGroup].units[key].label}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => { setUnitFrom(unitTo); setUnitTo(unitFrom); }}>互换单位</Button>
              </div>
            </div>
            <ResultCard
              title={`${unitAmount || 0} ${unitFrom} =`}
              result={unitResult}
              meta={`类别：${UNIT_GROUPS[unitGroup].label}`}
            />
          </section>
        )}

        {tab === "weather" && (
          <section className="grid gap-6 rounded-[2rem] bg-white p-5 shadow-sm ring-1 ring-slate-200 md:grid-cols-[1.2fr_0.8fr] sm:p-6">
            <div>
              <SectionTitle title="实时气象量换算" subtitle="输入城市后拉取当前温度、风速和气压，再用单位换算公式转换。" />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="城市">
                  <Input value={city} onChange={setCity} type="text" placeholder="上海 / Shanghai / Beijing / Tokyo" />
                </Field>
                <Field label="实时量">
                  <Select value={weatherQuantity} onChange={setWeatherQuantity}>
                    {Object.entries(WEATHER_QUANTITIES).map(([key, item]) => (
                      <option key={key} value={key}>{item.label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="当前值/自定义值">
                  <Input value={weatherAmount} onChange={setWeatherAmount} />
                </Field>
                <Field label="从">
                  <Select value={weatherFrom} onChange={setWeatherFrom}>
                    {unitKeys(weatherGroup).map((key) => (
                      <option key={key} value={key}>{UNIT_GROUPS[weatherGroup].units[key].label}</option>
                    ))}
                  </Select>
                </Field>
                <Field label="到">
                  <Select value={weatherTo} onChange={setWeatherTo}>
                    {unitKeys(weatherGroup).map((key) => (
                      <option key={key} value={key}>{UNIT_GROUPS[weatherGroup].units[key].label}</option>
                    ))}
                  </Select>
                </Field>
              </div>
              <div className="mt-4 flex flex-wrap gap-3">
                <Button onClick={fetchWeatherValue} disabled={weatherLoading}>获取实时数据</Button>
                <Button variant="secondary" onClick={() => { setWeatherFrom(weatherTo); setWeatherTo(weatherFrom); }}>互换单位</Button>
              </div>
              {weatherPlace ? (
                <div className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm leading-6 text-slate-600">
                  匹配地点：{weatherPlace.name}{weatherPlace.admin1 ? `, ${weatherPlace.admin1}` : ""}{weatherPlace.country ? `, ${weatherPlace.country}` : ""}
                  <br />
                  原始实时值：温度 {formatNumber(weatherPlace.raw.temperature_2m)} °C；风速 {formatNumber(weatherPlace.raw.wind_speed_10m)} km/h；气压 {formatNumber(weatherPlace.raw.pressure_msl)} hPa；湿度 {formatNumber(weatherPlace.raw.relative_humidity_2m)}%。
                </div>
              ) : null}
              {weatherDebug ? (
                <details className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 text-xs leading-6 text-slate-500">
                  <summary className="cursor-pointer font-semibold text-slate-700">调试信息：查看实际请求和 current 返回字段</summary>
                  <div className="mt-3 space-y-2 break-all">
                    <p>Geocoding URL：{weatherDebug.matchedGeoUrl}</p>
                    <p>Forecast URL：{weatherDebug.forecastUrl}</p>
                    <p>current 字段：{Object.keys(weatherDebug.current || {}).join(", ")}</p>
                    <p>单位字段：{Object.entries(weatherDebug.currentUnits || {}).map(([key, value]) => `${key}=${value}`).join("；")}</p>
                  </div>
                </details>
              ) : null}
            </div>
            <ResultCard
              title={`${WEATHER_QUANTITIES[weatherQuantity].label}：${weatherAmount || "—"} ${weatherFrom} =`}
              result={weatherResult}
              loading={weatherLoading}
              error={weatherError}
              meta={weatherFetchedAt ? `天气数据时间：${weatherFetchedAt}` : "点击“获取实时数据”后开始换算"}
            />
          </section>
        )}

        <footer className="mt-6 rounded-3xl bg-white p-5 text-xs leading-6 text-slate-500 shadow-sm ring-1 ring-slate-200">
          <p className="font-semibold text-slate-700">工程建议</p>
          <p>
            1) 常规单位不要调用 API；本地公式更稳定。2) 法币汇率通常不是秒级交易报价；若要做支付、交易、清结算，改用商业报价/银行报价源。3) 生产环境建议把 CoinGecko、Frankfurter、Open-Meteo 放到后端代理层，统一做缓存、限流、降级和日志。
          </p>
        </footer>
      </div>
    </main>
  );
}
