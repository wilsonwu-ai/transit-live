const query = new URLSearchParams(location.search);
if (
  query.get("city") === "toronto" &&
  query.get("view") === "3d" &&
  query.get("underground") !== "1"
) {
  document.body.style.background = "#162337";
  document.body.style.color = "white";
  document.body.innerHTML =
    '<main id="city-scene"><p id="loading" role="status">Building downtown Toronto…</p></main>';
  import("./toronto")
    .then(({ start }) => start(query))
    .catch((error) => {
      console.warn(error);
      document.body.innerHTML =
        '<p id="loading">Could not open Toronto 3D. Check your connection and WebGL support. <a href="?city=toronto">Return to the TTC map</a></p>';
    });
} else import("./main");
