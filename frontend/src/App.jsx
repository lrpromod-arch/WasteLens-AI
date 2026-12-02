import { useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import CitizenCaptureView from './views/CitizenCaptureView';
import AnalysisResultView from './views/AnalysisResultView';
import AdminDashboardView from './views/AdminDashboardView';

export default function App() {
  const [lastAnalysis, setLastAnalysis] = useState(null);

  return (
    <BrowserRouter>
      <div className="flex min-h-screen flex-col bg-slate-50">
        <Navbar />
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          <Routes>
            <Route
              path="/"
              element={<CitizenCaptureView onAnalysisComplete={setLastAnalysis} />}
            />
            <Route
              path="/analysis"
              element={<AnalysisResultView lastAnalysis={lastAnalysis} />}
            />
            <Route
              path="/analysis/:reportId"
              element={<AnalysisResultView lastAnalysis={lastAnalysis} />}
            />
            <Route path="/dashboard" element={<AdminDashboardView />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </main>
        <Footer />
      </div>
    </BrowserRouter>
  );
}
