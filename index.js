import fs from "fs/promises";
import "dotenv/config";

const API_KEY = process.env.OPENWEATHER_API_KEY;
const ORDERS_FILE = new URL("./orders.json", import.meta.url);
const OUTPUT_FILE = new URL("./orders.updated.json", import.meta.url);

// --demo runs the whole pipeline against canned weather responses so the
// flow (concurrency + golden logic + error handling) can be verified/demoed
// without burning a real API key or needing network access.
const DEMO_MODE = process.argv.includes("--demo");

const DEMO_WEATHER = {
  "New York": { main: "Rain", description: "heavy rain" },
  Mumbai: { main: "Clouds", description: "scattered clouds" },
  London: { main: "Snow", description: "light snow" },
};

/**
 * Fetches current weather for a single city from OpenWeatherMap.
 * Throws on any failure (bad city, network error, non-200 response) so the
 * caller can decide how to handle it — this function itself does NOT swallow
 * errors, keeping error handling centralized in processOrder().
 */
async function getWeatherForCity(city) {
  if (DEMO_MODE) {
    // Simulate the InvalidCity123 case failing exactly like a real 404 would.
    if (!DEMO_WEATHER[city]) {
      throw new Error(`City not found: "${city}"`);
    }
    return DEMO_WEATHER[city];
  }

  if (!API_KEY) {
    throw new Error(
      "Missing OPENWEATHER_API_KEY. Copy .env.example to .env and add your key."
    );
  }

  const url = `https://api.openweathermap.org/data/2.5/weather?q=${encodeURIComponent(
    city
  )}&appid=${API_KEY}&units=metric`;

  const response = await fetch(url);

  if (!response.ok) {
    // OpenWeatherMap returns 404 with a JSON body for unknown cities.
    throw new Error(`City not found: "${city}" (HTTP ${response.status})`);
  }

  const data = await response.json();
  return {
    main: data.weather[0].main, // e.g. "Rain", "Snow", "Extreme", "Clouds"
    description: data.weather[0].description, // e.g. "heavy rain"
  };
}

/**
 * AI Challenge: Weather-Aware Apology generator.
 * Produces a personalized, human-sounding delay message per order.
 */
function generateWeatherApology(customer, city, weatherDescription) {
  const firstName = customer.split(" ")[0];
  return `Hi ${firstName}, your order to ${city} is delayed due to ${weatherDescription}. We appreciate your patience!`;
}

const DELAY_TRIGGERING_CONDITIONS = new Set(["Rain", "Snow", "Extreme"]);

/**
 * Processes a single order: fetch weather, apply the golden-flow logic,
 * and never throw — failures are captured on the order object instead so
 * one bad city can't crash the batch.
 */
async function processOrder(order) {
  try {
    const weather = await getWeatherForCity(order.city);

    if (DELAY_TRIGGERING_CONDITIONS.has(weather.main)) {
      order.status = "Delayed";
      order.weather_condition = weather.main;
      order.apology_message = generateWeatherApology(
        order.customer,
        order.city,
        weather.description
      );
    } else {
      order.weather_condition = weather.main;
    }
  } catch (err) {
    // Resilience requirement: log the error, do not crash, leave the order
    // as-is (with an error note) so the batch keeps going.
    console.error(`[ERROR] Order ${order.order_id} (${order.city}): ${err.message}`);
    order.error = err.message;
  }

  return order;
}

async function main() {
  const raw = await fs.readFile(ORDERS_FILE, "utf-8");
  const orders = JSON.parse(raw);

  console.log(
    `Fetching weather for ${orders.length} orders concurrently${
      DEMO_MODE ? " (demo mode — using mocked responses)" : ""
    }...\n`
  );

  // Concurrency requirement: all requests fire at once via Promise.all.
  // Each individual request's errors are already caught inside processOrder,
  // so one failing city (InvalidCity123) can never cause Promise.all itself
  // to reject and abort the other in-flight requests.
  const updatedOrders = await Promise.all(orders.map(processOrder));

  await fs.writeFile(OUTPUT_FILE, JSON.stringify(updatedOrders, null, 2));

  console.log("Done. Results:\n");
  for (const order of updatedOrders) {
    if (order.error) {
      console.log(`  ${order.order_id} (${order.city}): FAILED — ${order.error}`);
    } else {
      console.log(`  ${order.order_id} (${order.city}): ${order.status}`);
      if (order.apology_message) {
        console.log(`    -> "${order.apology_message}"`);
      }
    }
  }

  console.log(`\nUpdated orders written to ${OUTPUT_FILE.pathname}`);
}

main().catch((err) => {
  // Only truly fatal, unrecoverable errors (e.g. orders.json missing) land
  // here — per-city failures never do.
  console.error("Fatal error:", err.message);
  process.exit(1);
});