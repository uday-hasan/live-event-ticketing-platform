import { Navbar } from "./components/Navbar";
import { Navigate, Route, Routes } from "react-router-dom";
import { SignInPage } from "./pages/SignInPage";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { EventsPage } from "./pages/EventsPage";
import { EventFormPage } from "./pages/EventFormPage";
import { EventDetailPage } from "./pages/EventDetailsPage";
import { BookingsPage } from "./pages/BookingPage";

function App() {
  return (
    <>
      <Navbar />
      <Routes>
        <Route
          path="/"
          element={<div className="text-white font-bold ">Home Page</div>}
        />
        <Route path="/login" element={<SignInPage />} />
        <Route
          path="/register"
          element={<Navigate to="/login?mode=register" replace />}
        />
        <Route
          path="/events"
          element={
            <ProtectedRoute>
              <EventsPage />
            </ProtectedRoute>
          }
        />

        <Route
          path="/events/new"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <EventFormPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/events/:id"
          element={
            <ProtectedRoute>
              <EventDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/events/:id/edit"
          element={
            <ProtectedRoute allowedRoles={["ORGANIZER"]}>
              <EventFormPage />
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
      </Routes>
    </>
  );
}

export default App;
