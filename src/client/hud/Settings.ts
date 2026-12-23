import { html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import { all, on, whileConnected } from "../Lifecycle";
import { Platform } from "../Platform";
import { icon } from "../ui/Icon";
import { getDefaultKeybinds, UserSettings } from "../UserSettings";
import { prefersReducedMotion } from "../utilities/ReducedMotion";
import { KEY_GROUPS, keyName } from "./keys";
import "./settings.css";

const QUALITIES = [
  ["auto", "Auto"],
  ["low", "Low"],
  ["high", "High"],
] as const;
/** What `darkMode` holds for each; null follows the system. */
const THEMES = [
  [null, "System"],
  [true, "Dark"],
  [false, "Light"],
] as const;
const MODIFIER = /^(Shift|Control|Alt|Meta)(Left|Right)$/;

/** Every setting on one page. Reads and writes UserSettings, so it works anywhere. */
@customElement("ef-settings")
export class Settings extends LitElement {
  /** The action waiting for its new key. */
  @state() private capturing: string | null = null;
  private readonly settings = new UserSettings();

  constructor() {
    super();
    whileConnected(this, () =>
      all(
        on(window, "keydown", this.capture, true),
        // The key that was just bound must not also act in the game.
        on(window, "keyup", this.release, true),
        on(window, "pointerdown", () => (this.capturing = null), true),
      ),
    );
  }

  protected createRenderRoot() {
    return this;
  }

  private bound: string | null = null;

  private capture = (e: KeyboardEvent): void => {
    if (this.capturing === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.code === "Escape") {
      this.capturing = null;
      this.bound = e.code;
      return;
    }
    // A modifier alone counts when it is let go without another key.
    if (MODIFIER.test(e.code)) return;
    this.bind(e.shiftKey ? `Shift+${e.code}` : e.code);
    this.bound = e.code;
  };

  private release = (e: KeyboardEvent): void => {
    if (this.bound === e.code) {
      this.bound = null;
      e.stopPropagation();
      return;
    }
    if (this.capturing === null) return;
    e.preventDefault();
    e.stopPropagation();
    if (MODIFIER.test(e.code)) this.bind(e.code);
  };

  private bind(key: string): void {
    const action = this.capturing;
    if (action === null) return;
    // One key, one action: whoever had it loses it.
    for (const [other, bind] of Object.entries(this.binds())) {
      if (bind === key && other !== action && LISTED.has(other)) {
        this.settings.setKeybind(other, "Null");
      }
    }
    this.settings.setKeybind(action, key);
    this.capturing = null;
  }

  private binds(): Record<string, string> {
    return this.settings.keybinds(Platform.isMac);
  }

  private set(change: () => void): void {
    change();
    this.requestUpdate();
  }

  render() {
    return html`${this.sound()}
    ${this.pick("Quality", QUALITIES, this.settings.quality(), (q) => this.settings.setQuality(q))}
    ${this.pick("Theme", THEMES, this.settings.darkMode(), (on) => this.settings.setDarkMode(on))}
    ${this.onOff("Gameplay tips", this.settings.gameplayTips(), (on) => this.settings.setGameplayTips(on))}
    ${this.onOff("Reduce motion", prefersReducedMotion(), (on) => this.settings.setReduceMotion(on))}
    ${Platform.hasKeyboard ? this.keys() : nothing}`;
  }

  private row(label: string, control: TemplateResult): TemplateResult {
    return html`<div class="hud-setting">
      <div>${label}</div>
      ${control}
    </div>`;
  }

  private sound(): TemplateResult {
    const percent = Math.round(this.settings.volume() * 100);
    return this.row(
      "Sound",
      html`<span class="flex w-52 max-w-[65%] flex-none items-center gap-3">
        <input
          class="range min-w-0 flex-1"
          type="range"
          min="0"
          max="100"
          .value=${String(percent)}
          style="--fill:${percent}%"
          aria-label="Sound volume"
          @input=${(e: Event) => {
            const { value } = e.target as HTMLInputElement;
            this.set(() => this.settings.setVolume(Number(value) / 100));
          }}
        />
        <span class="w-9 text-right text-paper-dim">${percent}</span>
      </span>`,
    );
  }

  private pick<T>(
    label: string,
    options: readonly (readonly [T, string])[],
    now: T,
    put: (value: T) => void,
  ): TemplateResult {
    return this.row(
      label,
      html`<div
        class="segmented flex-none"
        role="radiogroup"
        aria-label=${label}
      >
        ${options.map(
          ([value, name]) =>
            html`<button
              role="radio"
              aria-checked=${value === now}
              class=${value === now ? "on" : ""}
              @click=${() => this.set(() => put(value))}
            >
              ${name}
            </button>`,
        )}
      </div>`,
    );
  }

  private onOff(
    label: string,
    isOn: boolean,
    put: (on: boolean) => void,
  ): TemplateResult {
    return this.row(
      label,
      html`<button
        class="switch"
        role="switch"
        aria-checked=${isOn}
        aria-label=${label}
        @click=${() => this.set(() => put(!isOn))}
      ></button>`,
    );
  }

  private keys(): TemplateResult {
    const binds = this.binds();
    const defaults = getDefaultKeybinds(Platform.isMac);
    const changed = (action: string) =>
      (binds[action] ?? "Null") !== defaults[action];
    return html`
      ${KEY_GROUPS.map(
        ({ title, keys }) =>
          html`<h3 class="mb-1 mt-5 font-title text-lg">${title}</h3>
            ${keys.map(([action, label]) => {
              const waiting = this.capturing === action;
              const name = keyName(binds[action]);
              return html`<div class="hud-setting !min-h-9 !py-0.5">
                <span class="min-w-0">${label}</span>
                <span class="flex flex-none items-center gap-1">
                  ${
                    changed(action)
                      ? html`<button
                          class="btn btn-quiet btn-icon !min-h-8 !w-8"
                          aria-label="Reset ${label}"
                          data-tip="Back to ${
                            keyName(defaults[action]) || "no key"
                          }"
                          @click=${() =>
                            this.set(() =>
                              this.settings.setKeybind(
                                action,
                                defaults[action],
                              ),
                            )}
                        >
                          ${icon("backward-time", "size-4")}
                        </button>`
                      : nothing
                  }
                  <button
                    class="hud-bind ${waiting ? "on" : ""}"
                    aria-label="${label}: ${name || "no key"}"
                    @click=${() => (this.capturing = waiting ? null : action)}
                  >
                    ${waiting ? "Press a key" : name || "None"}
                  </button>
                </span>
              </div>`;
            })}`,
      )}
    `;
  }
}

const LISTED = new Set(
  KEY_GROUPS.flatMap((g) => g.keys.map(([action]) => action)),
);
