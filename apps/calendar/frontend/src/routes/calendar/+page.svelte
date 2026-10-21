<script lang="ts">
  // Legacy calendar app served from static; embedded full-height.
</script>

<svelte:head><title>Calendar - ECA</title></svelte:head>

<div class="frame-wrap">
  <iframe src="/calendar.html" title="Calendar"></iframe>
</div>

<style>
  .frame-wrap { position: fixed; inset: 0; padding-top: 0; }
  iframe { width: 100%; height: 100%; border: none; display: block; }
</style>
