window.addEventListener('DOMContentLoaded', async () => {
  document.getElementById('platform').textContent = window.api.platform;

  const version = await window.api.getElectronVersion();
  document.getElementById('electron-version').textContent = version;

  const message = document.getElementById('message');
  document.getElementById('btn-primary').addEventListener('click', () => {
    message.textContent = 'Кнопка нажата! 🎉';
    setTimeout(() => (message.textContent = ''), 2000);
  });
  document.getElementById('btn-secondary').addEventListener('click', () => {
    message.textContent = 'Tailwind CSS работает! ⚡';
    setTimeout(() => (message.textContent = ''), 2000);
  });
});
