# AI Log

Prompts used with Claude (Anthropic) while building this assignment.

### 1. Parallel fetching
> "Write a Node.js function that loops through an array of orders, each with
> a `city` field, and fetches the current weather for every city
> concurrently using `Promise.all` instead of awaiting each request one by
> one. Use the OpenWeatherMap current-weather endpoint."

### 2. Error handling / resilience
> "One of the cities in my orders array is invalid and OpenWeatherMap will
> return a 404 for it. Show me how to handle that so the failed city gets
> logged with a clear error message, but the other valid cities still get
> processed and Promise.all doesn't reject the whole batch because of one
> bad request."

### 3. Weather-Aware Apology (AI Challenge)
> "Write a small JS function generateWeatherApology(customer, city,
> weatherDescription) that returns a friendly, personalized one-line
> delivery-delay message using the customer's first name, e.g. 'Hi Alice,
> your order to New York is delayed due to heavy rain. We appreciate your
> patience!'"

### 4. Security / API key handling
> "How do I load an API key from a .env file in a Node.js ES-module
> project with dotenv and make sure I never commit the real key?"

### 5. Demo/verification without a real API key
> "I want to be able to demo and test this script's concurrency and error
> handling without needing a real OpenWeatherMap key or network access.
> Suggest a way to mock the weather-fetch function behind a --demo flag
> that still exercises the exact same downstream logic."

All AI-suggested code was reviewed, tested (npm run demo), and adjusted —
e.g. wrapping the fetch call in try/catch inside the mapped function
(rather than around the whole Promise.all) so a single failed city can't
abort the batch, and separating getWeatherForCity (throws) from
processOrder (catches) to keep error handling centralized in one place.