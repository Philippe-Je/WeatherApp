require("dotenv").config();

const express = require("express");
const path = require("path");
const axios = require("axios");

const app = express();

// EJS setup
app.set("view engine", "ejs");
app.set("views", path.join(__dirname, "views"));

// Static files (CSS)
app.use(express.static(path.join(__dirname, "public")));

// GET / -> homepage
app.get("/", (req, res) => {
  res.render("index");
});

// GET /search -> weather results
app.get("/search", async (req, res) => {
  const { city, units, lang, type } = req.query;

  const safeCity = city ? city.trim() : "";
  const safeUnits = units || "imperial"; // imperial=F, metric=C
  const safeLang = lang || "en";
  const safeType = type || "today";

  const apiKey = process.env.OPENWEATHER_API_KEY;

  const windUnit = safeUnits === "imperial" ? "mph" : "m/s";
  const tempUnit = safeUnits === "metric" ? "C" : "F";

  if (!safeCity) {
    return res.render("results", {
      query: { city: safeCity, units: safeUnits, lang: safeLang, type: safeType },
      type: safeType,
      todayWeather: null,
      forecastItems: [],
      cityName: "",
      errorMessage: "Please enter a city name.",
    });
  }

  try {
    if (!apiKey) {
      return res.render("results", {
        query: { city: safeCity, units: safeUnits, lang: safeLang, type: safeType },
        type: safeType,
        todayWeather: null,
        forecastItems: [],
        cityName: "",
        errorMessage: "Missing API key. Check your .env OPENWEATHER_API_KEY.",
      });
    }

    const baseURL = "https://api.openweathermap.org";

    // TODAY ONLY
    if (safeType === "today") {
      const endpoint = "/data/2.5/weather";

      const params = {
        q: safeCity,
        units: safeUnits,
        lang: safeLang,
        appid: apiKey,
      };

      const response = await axios.get(baseURL + endpoint, { params });
      const data = response.data;

      const iconCode = data.weather?.[0]?.icon;
      const iconUrl = iconCode
        ? `https://openweathermap.org/img/wn/${iconCode}@2x.png`
        : null;

      const todayWeather = {
        city: data.name,
        temp: Math.round(data.main?.temp),
        tempUnit,
        condition: data.weather?.[0]?.description || "N/A",
        iconUrl,
        humidity: data.main?.humidity,
        windSpeed: data.wind?.speed,
        windUnit,
      };

      return res.render("results", {
        query: { city: safeCity, units: safeUnits, lang: safeLang, type: safeType },
        type: safeType,
        todayWeather,
        forecastItems: [],
        cityName: "",
        errorMessage: null,
      });
    }

    // 5 DAY FORECAST
    const endpoint = "/data/2.5/forecast";

    const params = {
      q: safeCity,
      units: safeUnits,
      lang: safeLang,
      appid: apiKey,
    };

    const response = await axios.get(baseURL + endpoint, { params });
    const data = response.data;

    const cityName = data.city?.name || safeCity;
    const list = data.list || [];

    // Group entries by date (YYYY-MM-DD)
    const byDate = {};
    for (const entry of list) {
      if (!entry.dt_txt) continue;
      const dateKey = entry.dt_txt.split(" ")[0]; // "2025-12-16"
      if (!byDate[dateKey]) byDate[dateKey] = [];
      byDate[dateKey].push(entry);
    }

    // first 5 unique days
    const dateKeys = Object.keys(byDate).slice(0, 5);

    // Build one forecast item per day (prefer 12:00:00)
    const forecastItems = dateKeys.map((dateKey) => {
      const entries = byDate[dateKey];
      const selected =
        entries.find((e) => e.dt_txt.includes("12:00:00")) || entries[0];

      const iconCode = selected.weather?.[0]?.icon;
      const iconUrl = iconCode
        ? `https://openweathermap.org/img/wn/${iconCode}@2x.png`
        : null;

      return {
        when: new Date(dateKey).toDateString(),
        temp: Math.round(selected.main?.temp),
        tempUnit,
        condition: selected.weather?.[0]?.description || "N/A",
        iconUrl,
        humidity: selected.main?.humidity,
        windSpeed: selected.wind?.speed,
        windUnit,
      };
    });

    return res.render("results", {
      query: { city: safeCity, units: safeUnits, lang: safeLang, type: safeType },
      type: safeType,
      todayWeather: null,
      forecastItems,
      cityName,
      errorMessage:
        forecastItems.length === 0
          ? "No forecast data found. Try a different city."
          : null,
    });
  } catch (error) {
    const status = error.response?.status;

    let message = "Error fetching weather data. Please try again.";
    if (status === 404) message = "City not found. Please check spelling and try again.";

    return res.render("results", {
      query: { city: safeCity, units: safeUnits, lang: safeLang, type: safeType },
      type: safeType,
      todayWeather: null,
      forecastItems: [],
      cityName: "",
      errorMessage: message,
    });
  }
});

app.listen(3000, () => {
  console.log("Server running on http://localhost:3000");
});
