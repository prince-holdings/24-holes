import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { Toaster } from "sonner";
import { Layout } from "@/components/Layout";
import { RequireAuth } from "@/components/RequireAuth";
import { AuthProvider } from "@/hooks/useAuth";
import Account from "@/pages/Account";
import Admin from "@/pages/Admin";
import Dashboard from "@/pages/Dashboard";
import InspectionDetail from "@/pages/InspectionDetail";
import Invite from "@/pages/Invite";
import Login from "@/pages/Login";
import NotFound from "@/pages/NotFound";
import SharedInspection from "@/pages/SharedInspection";
import Signup from "@/pages/Signup";
import SiteDetail from "@/pages/SiteDetail";
import Sites from "@/pages/Sites";
import Team from "@/pages/Team";

const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 1 } },
});

export default function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AuthProvider>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/invite/:token" element={<Invite />} />
            <Route path="/s/:token" element={<SharedInspection />} />
            <Route element={<RequireAuth />}>
              <Route path="/account" element={<Account />} />
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="/inspections/:id" element={<InspectionDetail />} />
                <Route path="/sites" element={<Sites />} />
                <Route path="/sites/:id" element={<SiteDetail />} />
                <Route path="/team" element={<Team />} />
                <Route path="/admin" element={<Admin />} />
              </Route>
            </Route>
            <Route path="*" element={<NotFound />} />
          </Routes>
        </AuthProvider>
      </BrowserRouter>
      <Toaster position="bottom-right" />
    </QueryClientProvider>
  );
}
