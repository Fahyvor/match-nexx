import { useEffect } from 'react';
import {
  BrowserRouter as Router,
  Routes,
  Route,
  Navigate,
  Outlet,
} from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import Login from './pages/auth/Login';
import Register from './pages/auth/Register';
import ApplicantDashboard from './pages/applicant/Dashboard';
import CVBuilder from './pages/applicant/CVBuilder';
import CVPreview from './pages/applicant/CVPreview';
import RecruiterDashboard from './pages/recruiter/Dashboard';
import Settings from './pages/Settings';
import Footer from './components/Footer';
import Nav from './components/Nav';
import { useAppDispatch } from "./redux/hooks";
import { fetchStatesAndLgas } from './redux/slices/stateSlice';
import PageNotFound from './pages/PageNotFound';
import AllJobs from './pages/jobs/AllJobs';
import CreateJobPage from './pages/jobs/CreateJobs';
import JobApplication from './pages/applicant/JobApplication';
import Candidates from './pages/recruiter/Candidates';
import CandidatesProfile from './pages/recruiter/CandidatesProfile';
import PaymentResult from "./components/PaymentResult";
import PrivacyPolicy from './pages/PrivacyPolicy';
import TermsOfService from './pages/Terms';
import Pricing from './pages/Pricing';
import Documentation from './pages/Docs';
import SystemStatus from './pages/Status';
import NDPACompliance from './pages/NDPA-Compliance';
import SecurityOverview from './pages/Security';
import ContactUs from './pages/Contact';
import AboutUs from './pages/About';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import AdminLogin from './pages/admin/Login';
import AdminDashboard from './pages/admin/Dashboard';
import { AuthProvider, useAuth } from "./context/AuthContext";
import type { UserRole } from './types/auth';

export default function App() {
  return (
    <AuthProvider>
      <Router>
        <AppContent />
      </Router>
    </AuthProvider>
  );
}

function AppContent() {
  const dispatch = useAppDispatch();

  useEffect(() => {
    dispatch(fetchStatesAndLgas());
  }, [dispatch]);

  return (
    <>
      <Nav />
      <Routes>
        {/* Public Routes */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/pricing" element={<Pricing />} />
        <Route path="/docs" element={<Documentation />} />
        <Route path="/status" element={<SystemStatus />} />
        <Route path="/ndpa-compliance" element={<NDPACompliance />} />
        <Route path="/security" element={<SecurityOverview />} />
        <Route path="/about" element={<AboutUs />} />
        <Route path="/contact" element={<ContactUs />} />

        {/* Auth Routes */}
        <Route path="/admin/login" element={<AdminLogin />} />

        {/* Applicant Routes */}
        <Route element={<ProtectedRole role="applicant" />}>
          <Route path="/applicant/dashboard" element={<ApplicantDashboard />} />
          <Route path="/applicant/cv-builder" element={<CVBuilder />} />
          <Route path="/applicant/cv-preview" element={<CVPreview />} />
          <Route path="/applicant/apply-job/:jobId" element={<JobApplication />} />
        </Route>

        {/* Recruiter Routes */}
        <Route element={<ProtectedRole role="recruiter" />}>
          <Route path="/recruiter/dashboard" element={<RecruiterDashboard />} />
          <Route path="/recruiter/create-job" element={<CreateJobPage />} />
        </Route>
        <Route path="/jobs" element={<AllJobs />} />

        {/* Admin Routes */}
        <Route element={<ProtectedRole role="admin" />}>
          <Route path="/admin/dashboard" element={<AdminDashboard />} />
          <Route path="/admin/users" element={<div>Users Management</div>} />
          <Route path="/admin/announcements" element={<div>Announcement Settings</div>} />
          <Route path="/admin/emails" element={<div>Email Configuration</div>} />
        </Route>

        {/* Settings Route */}
        <Route element={<ProtectedRole role="admin" />}>
          <Route path="/settings" element={<Settings />} />
        </Route>

        {/* Other Routes */}
        <Route path="/candidates" element={<Candidates />} />
        <Route path="/candidates/:id" element={<CandidatesProfile />} />
        <Route path="/applicant/cv/payment/callback" element={<PaymentResult />} />
        <Route path="/applicant/cv/payment/success" element={<PaymentResult />} />
        <Route path="/applicant/cv/payment/failed" element={<PaymentResult />} />
        <Route path="*" element={<PageNotFound />} />
      </Routes>
      <Footer />
    </>
  );
}

// Protected layout route: verifies authentication and role, then renders nested routes
function ProtectedRole({ role }: { role: UserRole }) {
  const auth = useAuth();

  if (!auth.isAuthenticated) {
    return <Navigate to={role === 'admin' ? '/admin/login' : '/login'} replace />;
  }

  const userRole = auth.user?.role ?? auth.user?.userType;
  if (userRole !== role) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        Access Denied
      </div>
    );
  }

  return <Outlet />;
}
