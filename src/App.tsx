import { Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import Home from './pages/Home'
import Lessons from './pages/Lessons'
import Lesson from './pages/Lesson'
import Flashcards from './pages/Flashcards'
import Reels from './pages/Reels'
import Quiz from './pages/Quiz'
import NotFound from './pages/NotFound'
import LabHub from './pages/LabHub'
import LabConcepts from './pages/LabConcepts'
import Playground from './pages/Playground'
import Builder from './pages/Builder'
import { CaseDetail, CaseList } from './pages/Cases'

export default function App() {
  return (
    <Routes>
      <Route path="/reels" element={<Reels />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="/learn" element={<Lessons />} />
        <Route path="/learn/:slug" element={<Lesson />} />
        <Route path="/flashcards" element={<Flashcards />} />
        <Route path="/lab" element={<LabHub />} />
        <Route path="/lab/concepts" element={<LabConcepts key="concepts" />} />
        <Route path="/lab/code" element={<LabConcepts key="code" code />} />
        <Route path="/lab/playground" element={<Playground />} />
        <Route path="/lab/builder" element={<Builder />} />
        <Route path="/lab/cases" element={<CaseList />} />
        <Route path="/lab/cases/:id" element={<CaseDetail />} />
        <Route path="/quiz" element={<Quiz />} />
        <Route path="/quiz/:slug" element={<Quiz />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  )
}
