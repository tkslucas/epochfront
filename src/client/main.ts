import "./ui/theme.css";
import "./home/home.css";
import "./home/App";

const query = new URLSearchParams(location.search);
if (query.has("solo")) {
  void import("./home/quickStart").then(({ quickStart }) => quickStart(query));
} else {
  document.querySelector("#app")!.append(document.createElement("ef-app"));
}
