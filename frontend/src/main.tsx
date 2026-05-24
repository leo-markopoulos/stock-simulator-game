import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles.css';
import { installMockBackend } from './mock';

if (import.meta.env.VITE_MOCK_API === '1') {
  installMockBackend();
}

ReactDOM.createRoot(document.getElementById('root')!).render(<App />);
