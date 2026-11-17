<script>
  import headContent from './head.html?raw';
  import bodyContent from './body.html?raw';
</script>

<svelte:head>
  {@html headContent}
</svelte:head>

<div class="mini-project-content">
  {@html bodyContent}
</div>
