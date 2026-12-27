import { Navbar } from "./components/Navbar";
import { Navigate, Route, Routes } from "react-router-dom";
import { SignInPage } from "./pages/SignInPage";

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
      </Routes>
    </>
  );
}

export default App;
