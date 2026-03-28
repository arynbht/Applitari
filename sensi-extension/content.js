// HOW TO LOAD THIS EXTENSION IN CHROME:
// 1. Make sure the Sensi dev server is running: npm run dev
// 2. Open Chrome and go to chrome://extensions
// 3. Enable Developer Mode (toggle in top right)
// 4. Click "Load unpacked"
// 5. Select the /sensi-extension/ folder
// 6. Visit any Handshake job page to see the Sensi button
// 7. Click the Sensi icon in the Chrome toolbar to open the full app in a popup

if (!document.getElementById('sensi-trigger')) {

  // Floating trigger button
  const btn = document.createElement('div');
  btn.id = 'sensi-trigger';
  btn.innerHTML = '⚡ Sensi';
  btn.style.cssText = `
    position: fixed;
    bottom: 32px;
    right: 32px;
    background: #0D1117;
    color: #58A6FF;
    border: 1px solid #58A6FF;
    padding: 10px 18px;
    border-radius: 20px;
    font-size: 13px;
    font-weight: 700;
    cursor: pointer;
    z-index: 999999;
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    box-shadow: 0 0 12px rgba(88, 166, 255, 0.3);
    transition: box-shadow 0.2s ease;
    user-select: none;
  `;

  btn.onmouseenter = () => {
    btn.style.boxShadow = '0 0 20px rgba(88, 166, 255, 0.6)';
  };
  btn.onmouseleave = () => {
    btn.style.boxShadow = '0 0 12px rgba(88, 166, 255, 0.3)';
  };

  btn.onclick = () => {
    const existing = document.getElementById('sensi-sidebar');

    if (existing) {
      const isOpen = existing.dataset.open === 'true';
      existing.style.transform = isOpen ? 'translateX(440px)' : 'translateX(0px)';
      existing.dataset.open = isOpen ? 'false' : 'true';
      btn.innerHTML = isOpen ? '⚡ Sensi' : '✕ Close';
      return;
    }

    // First click — create and inject the sidebar iframe
    const sidebar = document.createElement('iframe');
    sidebar.id = 'sensi-sidebar';
    sidebar.src = 'http://localhost:5173';
    sidebar.dataset.open = 'true';
    sidebar.style.cssText = `
      position: fixed;
      top: 0;
      right: 0;
      width: 420px;
      height: 100vh;
      border: none;
      z-index: 999998;
      box-shadow: -4px 0 24px rgba(0, 0, 0, 0.6);
      transform: translateX(0px);
      transition: transform 0.3s ease;
    `;

    document.body.appendChild(sidebar);
    btn.innerHTML = '✕ Close';
  };

  document.body.appendChild(btn);
}
