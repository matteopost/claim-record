<script>
  // A pop up the facilitator shows to the room so people can join by
  // scanning, instead of typing an address into a phone. It draws a QR
  // code for the participant URL, which is simply this same server at
  // the root path. The QR is generated locally, with no internet.

  import { onMount, createEventDispatcher } from 'svelte';
  import QRCode from 'qrcode';

  // Whether the pop up is showing.
  export let open = false;

  const dispatch = createEventDispatcher();

  let joinUrl = '';
  let qrDataUrl = '';

  onMount(async () => {

    // The participant view is this same server at the root path. Whatever
    // address the facilitator opened the observer on, the phones use the
    // same one, so the QR always points at the right place on the network.
    joinUrl = window.location.origin + '/';

    qrDataUrl = await QRCode.toDataURL(joinUrl, {
      width: 520,
      margin: 1,
      color: { dark: '#111111', light: '#FFFFFF' }
    });
  });

  function close() {
    dispatch('close');
  }
</script>


{#if open}

  <!-- The dimmed backdrop. Clicking it closes the pop up. -->
  <div
    class="fixed inset-0 z-50 flex items-center justify-center bg-black/30 p-6"
    on:click={close}
    on:keydown={(e) => e.key === 'Escape' && close()}
    role="button"
    tabindex="-1"
  >

    <!-- The card. Clicks inside it do not close. -->
    <div class="bg-off-white border border-black/10 rounded-xl p-8 max-w-[520px] w-full text-center shadow-[0_24px_80px_rgba(17,17,17,0.12)]"
      on:click|stopPropagation role="dialog" tabindex="-1">

      <p class="eyebrow">Join the pilot</p>
      <h2 class="text-title text-ink mt-1">Scan to join</h2>

      <p class="text-caption text-ink-muted mt-2">
        Point your phone camera at the code, then enter a display name.
        Everyone must be on the same Wi-Fi.
      </p>

      {#if qrDataUrl}
        <img src={qrDataUrl} alt="QR code to join"
          class="mx-auto mt-6 w-[300px] h-[300px] rounded-md bg-white p-3" />
      {:else}
        <p class="text-caption text-ink-muted mt-6">Preparing the code…</p>
      {/if}

      <p class="text-body text-ink mt-5 break-all">{joinUrl}</p>

      <button class="button-primary w-full mt-6" on:click={close}>Close</button>
    </div>
  </div>

{/if}
