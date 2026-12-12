<script lang="ts">
  interface Props {
    reactions?: Record<string, number>;
    userReactions?: string[];
    onReact?: (emoji: string) => void;
    onUnreact?: (emoji: string) => void;
  }

  let {
    reactions = {},
    userReactions = [],
    onReact,
    onUnreact,
  }: Props = $props();

  const EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '😡'];
  let showPicker = $state(false);

  function handleEmojiClick(emoji: string) {
    showPicker = false;
    if (userReactions.includes(emoji)) {
      onUnreact?.(emoji);
    } else {
      onReact?.(emoji);
    }
  }
</script>

<div class="picker-wrapper">
  <button class="emoji-btn" onclick={() => (showPicker = !showPicker)} aria-label="Add reaction">
    😊
  </button>

  {#if showPicker}
    <div class="picker">
      {#each EMOJIS as emoji}
        <button
          class="emoji-option"
          class:selected={userReactions.includes(emoji)}
          onclick={() => handleEmojiClick(emoji)}
          title={`${emoji} ${reactions[emoji] ?? 0}`}
        >
          {emoji}
        </button>
      {/each}
    </div>
  {/if}
</div>

<style>
  .picker-wrapper {
    position: relative;
  }
  .emoji-btn {
    background: #f0f0f0;
    border: 1px solid #ddd;
    border-radius: 20px;
    padding: 4px 8px;
    font-size: 14px;
    cursor: pointer;
  }
  .picker {
    position: absolute;
    bottom: 100%;
    left: 0;
    background: white;
    border: 1px solid #ddd;
    border-radius: 8px;
    padding: 8px;
    display: grid;
    grid-template-columns: repeat(3, 1fr);
    gap: 4px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
    z-index: 10;
  }
  .emoji-option {
    background: none;
    border: 1px solid #eee;
    padding: 4px 8px;
    font-size: 18px;
    cursor: pointer;
    border-radius: 4px;
  }
  .emoji-option:hover {
    background: #f5f5f5;
  }
  .emoji-option.selected {
    background: #e3f2fd;
    border-color: #2196f3;
  }
</style>
