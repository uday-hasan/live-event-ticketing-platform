import { Navigate, Outlet, Route, Routes } from "react-router-dom";
import useAuthStore from "./store/auth";
import { Navbar } from "./components/Navbar";
import { OrganizerLayout } from "./components/OrganizerLayout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { SignInPage } from "./pages/SignInPage";
import { EventsPage } from "./pages/EventsPage";
import { EventDetailPage } from "./pages/EventDetailsPage";
import { EventFormPage } from "./pages/EventFormPage";
import { BookingsPage } from "./pages/BookingPage";
import { OrganizerDashboardPage } from "./pages/OrganizerDashboardPage";
import { OrganizerEventsPage } from "./pages/OrganizerEventsPage";
import { CheckoutPage } from "./pages/CheckoutPage";

function CustomerLayout() {
  const user = useAuthStore((s) => s.user);
  if (user?.role === "ORGANIZER") {
    return <Navigate to="/organizer/events" replace />;
  }
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />
      <Outlet />
    </div>
  );
}

function AuthLayout() {
  return (
    <div className="min-h-screen bg-slate-950 text-white">
      <Navbar />
      <SignInPage />
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/signin" element={<AuthLayout />} />

      {/* Customer Routes (Top Navbar) */}
      <Route element={<CustomerLayout />}>
        <Route
          path="/events"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <EventsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/events/:id"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <EventDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/bookings"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <BookingsPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/checkout/:holdId"
          element={
            <ProtectedRoute allowedRoles={["CUSTOMER"]}>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
      </Route>

      {/* Organizer Routes (Left Sidebar Layout) */}
      <Route
        path="/organizer"
        element={
          <ProtectedRoute allowedRoles={["ORGANIZER"]}>
            <OrganizerLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<Navigate to="/organizer/dashboard" replace />} />
        <Route path="dashboard" element={<OrganizerDashboardPage />} />
        <Route path="events" element={<OrganizerEventsPage />} />
        <Route path="events/new" element={<EventFormPage />} />
        <Route path="events/:id" element={<EventDetailPage />} />
        <Route path="events/:id/edit" element={<EventFormPage />} />
      </Route>

      <Route path="*" element={<Navigate to="/events" replace />} />
    </Routes>
  );
}
