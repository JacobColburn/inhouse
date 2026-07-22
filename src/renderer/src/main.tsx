import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { installRafFallback } from './rafFallback'

if (import.meta.env.DEV) installRafFallback()

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
)
