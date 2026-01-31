import React from 'react';
import { BrowserRouter as Router, Routes, Route } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from 'react-query';
import { Toaster } from 'react-hot-toast';

import { AuthProvider } from './contexts/AuthContext';
import { ThemeProvider } from './contexts/ThemeContext';

import Layout from './components/Layout';
import ProtectedRoute from './components/ProtectedRoute';

// Pages
import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import ForgotPassword from './pages/ForgotPassword';

// Donor Pages
import DonorDashboard from './pages/donor/Dashboard';
import DonorProfile from './pages/donor/Profile';
import DonorMatches from './pages/donor/Matches';
import DonorMessages from './pages/donor/Messages';

// Requester Pages
import RequesterDashboard from './pages/requester/Dashboard';
import CreateRequest from './pages/requester/CreateRequest';
import MyRequests from './pages/requester/MyRequests';
import SearchDonors from './pages/requester/SearchDonors';
import RequesterMessages from './pages/requester/Messages';

// Admin Pages
import AdminDashboard from './pages/admin/Dashboard';
import AdminUsers from './pages/admin/Users';
import AdminRequests from './pages/admin/Requests';
import AdminVerification from './pages/admin/Verification';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <AuthProvider>
          <Router>
            <div className="min-h-screen bg-gray-50 dark:bg-gray-900">
              <Routes>
                {/* Public Routes */}
                <Route path="/" element={<Layout><Home /></Layout>} />
                <Route path="/login" element={<Layout><Login /></Layout>} />
                <Route path="/register" element={<Layout><Register /></Layout>} />
                <Route path="/verify-email" element={<Layout><VerifyEmail /></Layout>} />
                <Route path="/forgot-password" element={<Layout><ForgotPassword /></Layout>} />

                {/* Donor Routes */}
                <Route path="/donor" element={
                  <ProtectedRoute allowedRoles={['donor']}>
                    <Layout><DonorDashboard /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/donor/profile" element={
                  <ProtectedRoute allowedRoles={['donor']}>
                    <Layout><DonorProfile /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/donor/matches" element={
                  <ProtectedRoute allowedRoles={['donor']}>
                    <Layout><DonorMatches /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/donor/messages" element={
                  <ProtectedRoute allowedRoles={['donor']}>
                    <Layout><DonorMessages /></Layout>
                  </ProtectedRoute>
                } />

                {/* Requester Routes */}
                <Route path="/requester" element={
                  <ProtectedRoute allowedRoles={['requester']}>
                    <Layout><RequesterDashboard /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/requester/create-request" element={
                  <ProtectedRoute allowedRoles={['requester']}>
                    <Layout><CreateRequest /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/requester/requests" element={
                  <ProtectedRoute allowedRoles={['requester']}>
                    <Layout><MyRequests /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/requester/search" element={
                  <ProtectedRoute allowedRoles={['requester']}>
                    <Layout><SearchDonors /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/requester/messages" element={
                  <ProtectedRoute allowedRoles={['requester']}>
                    <Layout><RequesterMessages /></Layout>
                  </ProtectedRoute>
                } />

                {/* Admin Routes */}
                <Route path="/admin" element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <Layout><AdminDashboard /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/admin/users" element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <Layout><AdminUsers /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/admin/requests" element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <Layout><AdminRequests /></Layout>
                  </ProtectedRoute>
                } />
                <Route path="/admin/verification" element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <Layout><AdminVerification /></Layout>
                  </ProtectedRoute>
                } />
              </Routes>

              <Toaster
                position="top-right"
                toastOptions={{
                  duration: 4000,
                  style: {
                    background: '#363636',
                    color: '#fff',
                  },
                  success: {
                    duration: 3000,
                    iconTheme: {
                      primary: '#10b981',
                      secondary: '#fff',
                    },
                  },
                  error: {
                    duration: 5000,
                    iconTheme: {
                      primary: '#ef4444',
                      secondary: '#fff',
                    },
                  },
                }}
              />
            </div>
          </Router>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}

export default App;