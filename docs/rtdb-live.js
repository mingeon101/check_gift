export const databaseUrl = "https://coupon-be4b5-default-rtdb.firebaseio.com";

// Fetch a fresh view after changes rather than stitching together separate streams.
export function watchDatabase(paths, onChange) {
  let timer;
  const schedule = () => {
    clearTimeout(timer);
    timer = setTimeout(onChange, 100);
  };
  for (const path of paths) {
    const source = new EventSource(databaseUrl + path + ".json");
    source.addEventListener("put", schedule);
    source.addEventListener("patch", schedule);
  }
}
