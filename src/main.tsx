import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { MotionConfig } from 'framer-motion'
import { MusicProvider } from './components/MusicProvider'
import App from './App'
import './index.css'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <MotionConfig reducedMotion="user">
        <MusicProvider>
          <App />
        </MusicProvider>
      </MotionConfig>
    </BrowserRouter>
  </StrictMode>,
)
