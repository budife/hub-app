<script lang="ts">
  /**
   * Reaction popup. Rendered next to the Like button and controlled by `open`
   * (FeedPost opens it on hover for pointer devices and on long-press for touch).
   * No trigger button of its own — the action bar keeps just Like + Komentar.
   */
  interface Props {
    open?: boolean;
    reactions?: Record<string, number>;
    userReactions?: string[];
    onReact?: (emoji: string) => void;
    onUnreact?: (emoji: string) => void;
  }

  let {
    open = $bindable(false),
    reactions = {},
    userReactions = [],
    onReact,
    onUnreact,
  }: Props = $props();

  const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];

  function pick(emoji: string) {
    open = false;
    if (userReactions.includes(emoji)) onUnreact?.(emoji);
    else onReact?.(emoji);
  }
</script>

{#if open}
  <div class="picker" role="menu" aria-label="Pilih reaksi">
    {#each EMOJIS as emoji}
      <button
        class="emoji-option"
        class:selected={userReactions.includes(emoji)}
        onclick={() => pick(emoji)}
        type="button"
        role="menuitem"
        title={`${emoji} ${reactions[emoji] ?? 0}`}
      >
        {emoji}
      </button>
    {/each}
  </div>
{/if}

<style>
  .picker {
    position: absolute;
    bottom: calc(100% + 8px);
    left: 0;
    z-index: 40;
    display: flex;
    gap: 2px;
    padding: 6px;
    background: var(--bg-elevated, #fff);
    border: 1px solid var(--border, #e2e8f0);
    border-radius: 999px;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.14);
    animation: pop 0.12s ease-out;
  }

  @keyframes pop {
    from {
      opacity: 0;
      transform: translateY(4px) scale(0.96);
    }
    to {
      opacity: 1;
      transform: translateY(0) scale(1);
    }
  }

  .emoji-option {
    background: none;
    border: none;
    padding: 2px 4px;
    font-size: 20px;
    line-height: 1;
    cursor: pointer;
    border-radius: 999px;
    transition: transform 0.12s ease, background 0.12s ease;
  }

  .emoji-option:hover {
    transform: scale(1.28) translateY(-2px);
    background: var(--bg, #f1f5f9);
  }

  .emoji-option.selected {
    background: rgba(37, 99, 235, 0.12);
  }
</style>