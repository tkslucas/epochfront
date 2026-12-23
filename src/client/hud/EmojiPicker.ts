import { AllPlayers } from "@openfront/engine-api/game/GameTypes";
import { type Emoji, flattenedEmojiTable } from "@openfront/engine-api/Schemas";
import { html, nothing } from "lit";
import { customElement, state } from "lit/decorators.js";
import { emojiSections, FAVORITE_SLOTS, favoriteKeyLabel } from "../EmojiKeys";
import {
  CloseViewEvent,
  EmojiKeyEvent,
  EmojiTableVisibleEvent,
  ShowEmojiMenuEvent,
} from "../InputHandler";
import { Platform } from "../Platform";
import { SendEmojiIntentEvent } from "../Transport";
import { icon } from "../ui/Icon";
import type { PlayerView } from "../view";
import { PickEmojiEvent } from "./events";
import { emblem, nameOf } from "./format";
import { HudElement } from "./HudElement";

/** Used until the player has sent some of their own. */
const FIRST: readonly Emoji[] = ["🤝", "👍", "👎", "🆘", "🎯", "😡"];

/** Says something to one player, or to everyone. */
@customElement("ef-emoji-picker")
export class EmojiPicker extends HudElement {
  @state() private to: PlayerView | null = null;

  protected start(): void {
    this.listen(PickEmojiEvent, (e) => this.open(e.player));
    this.listen(ShowEmojiMenuEvent, (e) => {
      const { transform } = this.context.stage;
      const cell = transform.screenToWorldCoordinates(e.x, e.y);
      if (!this.game.isValidCoord(cell.x, cell.y)) return;
      const owner = this.game.owner(this.game.ref(cell.x, cell.y));
      // Over nobody's land, speak to everyone.
      this.open(owner.isPlayer() ? (owner as PlayerView) : this.me);
    });
    this.listen(EmojiKeyEvent, (e) => {
      if (this.to !== null) this.send(this.recent()[e.slot]);
    });
    this.listen(CloseViewEvent, () => this.close());
    this.keep(() => this.close());
  }

  private open(to: PlayerView | null): void {
    if (to === null || !this.context.settings.emojis()) return;
    if (this.me?.isAlive() !== true || this.game.inSpawnPhase()) return;
    this.emit(new CloseViewEvent());
    this.to = to;
    this.emit(new EmojiTableVisibleEvent(true));
  }

  private close(): void {
    if (this.to === null) return;
    this.to = null;
    this.emit(new EmojiTableVisibleEvent(false));
  }

  private recent(): Emoji[] {
    const used = this.context.settings
      .favoriteEmojis()
      .filter((e): e is Emoji => e !== null);
    return [...new Set([...used, ...FIRST])].slice(0, FAVORITE_SLOTS);
  }

  private send(emoji: Emoji | undefined): void {
    const { to } = this;
    if (to === null || emoji === undefined) return;
    this.emit(
      new SendEmojiIntentEvent(
        to === this.me ? AllPlayers : to,
        flattenedEmojiTable.indexOf(emoji),
      ),
    );
    const { settings } = this.context;
    const recent = this.recent();
    // The keys under the fingers stay put: only a new emoji shifts them.
    if (!recent.includes(emoji)) {
      settings.setFavoriteEmojis([emoji, ...recent].slice(0, FAVORITE_SLOTS));
    }
    this.close();
  }

  render() {
    const { to } = this;
    if (to === null) return nothing;
    const face = (e: Emoji, key?: string) =>
      html`<button
        class="hud-emoji"
        aria-label=${e}
        @click=${() => this.send(e)}
      >
        ${e}${
          key === undefined
            ? nothing
            : html`<span class="hud-key">${key.toUpperCase()}</span>`
        }
      </button>`;
    return html`<div class="hud-modal" @click=${this.outside}>
      <section
        class="panel animate-rise w-[22.5rem] max-w-full p-3"
        aria-label="Send an emoji"
      >
        <header class="mb-2 flex items-center gap-2">
          ${
            to === this.me
              ? html`<h2 class="panel-title flex-1">To everyone</h2>`
              : html`${emblem(to, "sm")}
                  <h2 class="panel-title min-w-0 flex-1 truncate">
                    To ${nameOf(to)}
                  </h2>`
          }
          <button
            class="btn btn-quiet btn-icon"
            aria-label="Close"
            @click=${() => this.close()}
          >
            ${icon("cancel", "size-4")}
          </button>
        </header>
        <div class="hud-emojis">
          ${this.recent().map((e, i) =>
            face(e, Platform.hasKeyboard ? favoriteKeyLabel(i) : undefined),
          )}
        </div>
        <div class="hairline my-2"></div>
        <div class="scroll-thin max-h-[46vh] overflow-y-auto">
          <div class="hud-emojis">
            ${emojiSections.flatMap((s) => s.emojis.map((e) => face(e)))}
          </div>
        </div>
      </section>
    </div>`;
  }

  private outside = (e: Event): void => {
    if (e.target === e.currentTarget) this.close();
  };
}
