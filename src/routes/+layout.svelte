<script>
  // Root layout. Loads the Inter font locally (so the pilot works with
  // no internet) and the global stylesheet. Every page renders inside it.

  import '@fontsource/inter/400.css';
  import '@fontsource/inter/500.css';
  import '@fontsource/inter/600.css';
  import '../app.css';
</script>

<slot />
