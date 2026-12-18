/* Stanford — Shared public-page footer: contact number + WhatsApp click-to-chat.
   Only mounts when the page has an explicit #site-footer element (main portal).
   Override colors via CSS vars on #site-footer when needed. */
(function () {
  const PHONE_DISPLAY = '01212881144';
  const PHONE_TEL = '+201212881144';
  const WHATSAPP_URL = 'https://wa.me/201212881144';

  function mount() {
    const el = document.getElementById('site-footer');
    if (!el) return;
    el.innerHTML = `
      <footer class="site-footer">
        <div class="site-footer-inner">
          <div class="site-footer-brand">
            <div class="site-footer-brand-icon" aria-hidden="true"><i class="ti ti-school"></i></div>
            <div class="site-footer-brand-text">
              <strong>Stanford Language School</strong>
              <span>Need help? We’re here for students &amp; parents</span>
            </div>
          </div>

          <div class="site-footer-support">
            <div class="site-footer-support-label">
              <i class="ti ti-headset"></i>
              <span>Support</span>
            </div>
            <div class="site-footer-actions">
              <a class="site-footer-contact" href="tel:${PHONE_TEL}">
                <span class="site-footer-contact-icon" aria-hidden="true"><i class="ti ti-phone-call"></i></span>
                <span class="site-footer-contact-text">
                  <small>Call us</small>
                  <strong dir="ltr">${PHONE_DISPLAY}</strong>
                </span>
              </a>
              <a class="site-footer-whatsapp" href="${WHATSAPP_URL}" target="_blank" rel="noopener">
                <i class="ti ti-brand-whatsapp"></i>
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
        <div class="site-footer-copy">© ${new Date().getFullYear()} Stanford Language School · LMS</div>
      </footer>`;
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
