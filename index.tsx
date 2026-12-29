import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
// In your main.tsx or index.tsx
// import './styles/styles.css';
// import './styles/material-icons.css';
// import './styles/prose.css';
// import './styles/app-styles.css';
const rootElement = document.getElementById('root');
if (!rootElement) {
  throw new Error("Could not find root element to mount to");
}

const root = ReactDOM.createRoot(rootElement);
root.render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);