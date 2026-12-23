import "./ui/theme.css";
import "./home/home.css";
import "./home/App";
import { USER_SETTINGS_CHANGED_EVENT, UserSettings } from "./UserSettings";
import { applyDarkMode } from "./utilities/DarkMode";
import { applyReducedMotion } from "./utilities/ReducedMotion";

const settings = new UserSettings();
const calm = () => applyReducedMotion(settings);
calm();
addEventListener(`${USER_SETTINGS_CHANGED_EVENT}:reduceMotion`, calm);
const dim = () => applyDarkMode(settings);
dim();
addEventListener(`${USER_SETTINGS_CHANGED_EVENT}:darkMode`, dim);

const query = new URLSearchParams(location.search);
if (query.has("solo")) {
  void import("./home/quickStart").then(({ quickStart }) => quickStart(query));
} else {
  document.querySelector("#app")!.append(document.createElement("ef-app"));
}
