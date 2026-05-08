import { Toaster } from "@/components/ui/toaster"
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClientInstance } from '@/lib/query-client'
import { BrowserRouter as Router, Route, Routes } from 'react-router-dom';
import PageNotFound from '@/lib/PageNotFound';
import { AuthProvider, useAuth } from '@/lib/AuthContext';
import UserNotRegisteredError from '@/components/UserNotRegisteredError';
import Chat from '@/pages/Chat';
import ChatImageGenerate from "./components/chat/ChatImageGenerate";
import Agent from '@/pages/Agent';
import Profile from '@/pages/Profile';
import Slides from '@/pages/slides';
import { ModelProvider } from '@/providers/ModelProvider';
// Add page imports here

const AuthenticatedApp = () => {
  const { isLoadingAuth, isLoadingPublicSettings, authError, navigateToLogin } = useAuth();

  // Show loading spinner while checking app public settings or auth
  if (isLoadingPublicSettings || isLoadingAuth) {
    return (
      <div className="fixed inset-0 flex items-center justify-center">
        <div className="w-8 h-8 border-4 border-slate-200 border-t-slate-800 rounded-full animate-spin"></div>
      </div>
    );
  }

  // Handle authentication errors
  if (authError) {
    if (authError.type === 'user_not_registered') {
      return <UserNotRegisteredError />;
    } else if (authError.type === 'auth_required') {
      // Redirect to login automatically
      navigateToLogin();
      return null;
    }
  }

  // Render the main app
  return (
    <Routes>
      <Route path="/" element={<Chat />} />
      <Route path='/create' element={<ChatImageGenerate />} />
      <Route path='/agent' element={<Agent />} />
      <Route path='/profile' element={<Profile />} />
      <Route path='/slides' element={<Slides />} />
      <Route path="*" element={<PageNotFound />} />
    </Routes>
  );
};


import { TooltipProvider } from "@/components/ui/tooltip"

function App() {

  return (
    <AuthProvider>
      <TooltipProvider>
        <QueryClientProvider client={queryClientInstance}>
          <ModelProvider>
            <Router>
              <AuthenticatedApp />
            </Router>
          </ModelProvider>
          <Toaster />
        </QueryClientProvider>
      </TooltipProvider>
    </AuthProvider>
  )
}

export default App