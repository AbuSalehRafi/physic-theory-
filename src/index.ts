import { PresentationApp } from './ui/presentationApp';

document.addEventListener('DOMContentLoaded', () => {
  const root = document.getElementById('root');
  if (!root) return;
  new PresentationApp(root);
});
