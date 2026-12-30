// #region weather
export async function getWeather(city, { fetchFn = fetch, timeoutMs = 2000 } = {}) {
  const response = await fetchFn(`https://api.weather.example/v1?city=${encodeURIComponent(city)}`, {
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!response.ok) throw new Error(`Weather service answered ${response.status}`);
  const body = await response.json();
  return { city, celsius: body.temp_c };
}
// #endregion
