import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import AppShell from './layouts/AppShell.jsx'
import BatchPage from './pages/BatchPage.jsx'
import HealthPage from './pages/HealthPage.jsx'
import InsertPage from './pages/InsertPage.jsx'
import QueryPage from './pages/QueryPage.jsx'
import RawPage from './pages/RawPage.jsx'
import StatsPage from './pages/StatsPage.jsx'

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route element={<AppShell />}>
          <Route path="/" element={<Navigate to="/insert" replace />} />
          <Route path="/insert" element={<InsertPage />} />
          <Route path="/query" element={<QueryPage />} />
          <Route path="/batch" element={<BatchPage />} />
          <Route path="/health" element={<HealthPage />} />
          <Route path="/stats" element={<StatsPage />} />
          <Route path="/raw" element={<RawPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/insert" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
