import { html, LitElement, nothing, type TemplateResult } from "lit";
import { customElement, state } from "lit/decorators.js";
import { all, on, whileConnected } from "../Lifecycle";
import { Platform } from "../Platform";
import { icon } from "../ui/Icon";
import {
  type AudioCategory,
  getDefaultKeybinds,
  type Toggle,
  UserSettings,
} from "../UserSettings";
import { prefersReducedMotion } from "../utilities/ReducedMotion";
import { KEY_GROUPS, keyName } from "./keys";
import "./settings.css";

const CHANNELS: readonly (readonly [AudioCategory, string])[] = [
  ["master", "Everything"],
  ["music", "Music"],
  ["effects", "Effects"],
  ["alerts", "Alerts"],
  ["ambience", "Ambience"],
  ["interface", "Interface"],
];
const TABS = ["Game", "Sound", "Keys"] as const;
type Tab = (typeof TABS)[number];
const MODIFIER = /^(Shift|Control|Alt|Meta)(Left|Right)$/;

/** Every setting. Reads and writes UserSettings, so it works anywhere. */
@customElement("ef-settings")
export class Settings extends LitElement {
  @state() private tab: Tab = "Game";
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
    const tabs = Platform.hasKeyboard ? TABS : TABS.slice(0, 2);
    return html`<div class="flex h-full min-h-0 flex-col">
      <div class="segmented segmented-wide mb-3 flex-none" role="tablist">
        ${tabs.map(
          (t) =>
            html`<button
              role="tab"
              aria-selected=${t === this.tab}
              class=${t === this.tab ? "on" : ""}
              @click=${() => (this.tab = t)}
            >
              ${t}
            </button>`,
        )}
      </div>
      <div class="scroll-thin min-h-0 flex-1 overflow-y-auto pr-1">
        ${
          this.tab === "Game"
            ? this.game()
            : this.tab === "Sound"
              ? this.sound()
              : this.keys()
        }
      </div>
    </div>`;
  }

  private row(
    label: string,
    control: TemplateResult,
    about?: string,
  ): TemplateResult {
    return html`<div class="hud-setting">
      <div class="min-w-0">
        <div>${label}</div>
        ${
          about === undefined
            ? nothing
            : html`<div class="text-sm leading-tight text-paper-dim">
                ${about}
              </div>`
        }
      </div>
      ${control}
    </div>`;
  }

  private choice<T extends string>(
    label: string,
    options: readonly (readonly [T, string])[],
    now: T,
    pick: (value: T) => void,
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
              @click=${() => this.set(() => pick(value))}
            >
              ${name}
            </button>`,
        )}
      </div>`,
    );
  }

  private toggle(name: Toggle, label: string, about?: string): TemplateResult {
    return this.onOff(
      label,
      this.settings.toggle(name),
      (on) => this.settings.setToggle(name, on),
      about,
    );
  }

  private onOff(
    label: string,
    isOn: boolean,
    put: (on: boolean) => void,
    about?: string,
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
      about,
    );
  }

  private game(): TemplateResult {
    const { settings } = this;
    const world = settings.view() === "world";
    return html`
      ${this.choice(
        "View",
        [
          ["world", "3D world"],
          ["strategic", "Strategic"],
        ],
        settings.view(),
        (v) => settings.setView(v),
      )}
      ${
        world
          ? html`${this.choice(
              "Quality",
              [
                ["auto", "Auto"],
                ["low", "Low"],
                ["high", "High"],
              ],
              settings.quality(),
              (q) => settings.setQuality(q),
            )}
            ${this.toggle("tilt", "Tilt the camera when close")}`
          : nothing
      }
      ${this.toggle("advisor", "Advisor")} ${this.toggle("emojis", "Emojis")}
      ${this.toggle("attackingTroopsOverlay", "Troop counts at the front")}
      ${
        Platform.isTouch
          ? nothing
          : html`${this.toggle("cursorCostLabel", "Cost beside the cursor")}
            ${this.toggle(
              "leftClickOpensMenu",
              "Left click opens the menu",
              "Instead of attacking",
            )}`
      }
      ${this.toggle("goToPlayer", "Move the camera to your land at the start")}
      ${this.onOff("Reduce motion", prefersReducedMotion(), (on) =>
        settings.setReduceMotion(on),
      )}
    `;
  }

  private sound(): TemplateResult {
    return html`
      ${CHANNELS.map(([channel, label]) => {
        const percent = Math.round(this.settings.audioVolume(channel) * 100);
        return this.row(
          label,
          html`<span class="flex w-52 max-w-[55%] flex-none items-center gap-3">
            <input
              class="range min-w-0 flex-1"
              type="range"
              min="0"
              max="100"
              .value=${String(percent)}
              style="--fill:${percent}%"
              aria-label="${label} volume"
              @input=${(e: Event) =>
                this.set(() =>
                  this.settings.setAudioVolume(
                    channel,
                    Number((e.target as HTMLInputElement).value) / 100,
                  ),
                )}
            />
            <span class="w-9 text-right text-paper-dim">${percent}</span>
          </span>`,
        );
      })}
      ${this.toggle("muteOnBlur", "Mute in the background")}
      ${
        this.settings.muteOnBlur()
          ? this.toggle("alertsWhenUnfocused", "Still play alerts")
          : nothing
      }
    `;
  }

  private keys(): TemplateResult {
    const binds = this.binds();
    const defaults = getDefaultKeybinds(Platform.isMac);
    const changed = (action: string) =>
      (binds[action] ?? "Null") !== defaults[action];
    return html`
      ${KEY_GROUPS.map(
        ({ title, keys }) =>
          html`<h3 class="mb-1 mt-4 font-title text-lg first:mt-0">${title}</h3>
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
