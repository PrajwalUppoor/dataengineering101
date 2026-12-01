import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import Lessons from './pages/Lessons'
import Lesson from './pages/Lesson'
import Flashcards from './pages/Flashcards'
import Reels from './pages/Reels'
import Quiz from './pages/Quiz'
import NotFound from './pages/NotFound'
import Lab from './pages/Lab'

export default function App() {
  return (
    <Routes>
      <Route path="/reels" element={<Reels />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="/learn" element={<Lessons />} />
        <Route path="/learn/:slug" element={<Lesson />} />
        <Route path="/flashcards" element={<Flashcards />} />
        <Route path="/lab" element={<Lab />} />
        <Route path="/quiz" element={<Quiz />} />
        <Route path="/quiz/:slug" element={<Quiz />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
