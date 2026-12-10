import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createBrowserRouter, Outlet, RouterProvider, ScrollRestoration } from "react-router";
import { AppLayout } from "./components/AppLayout";
import { Landing } from "./pages/landing/Landing";
import { AuthPage } from "./pages/AuthPage";
import { Dasbor } from "./pages/Dasbor";
import { Unggah } from "./pages/Unggah";
import { Job } from "./pages/Job";
import { Kredit } from "./pages/Kredit";
import { NotFound } from "./pages/NotFound";

import "./styles/base.css";
import "./styles/layout.css";
import "./styles/scene.css";
import "./styles/landing.css";
import "./styles/auth.css";
import "./styles/app.css";

function Root() {
  return (
    <>
      <Outlet />
      <ScrollRestoration />
    </>
  );
}

/* peta halaman: USERFLOW.md §1 (P1–P7) */
const router = createBrowserRouter([
  {
    element: <Root />,
    children: [
      { path: "/", element: <Landing /> },
      { path: "/masuk", element: <AuthPage mode="masuk" key="masuk" /> },
      { path: "/daftar", element: <AuthPage mode="daftar" key="daftar" /> },
      {
        element: <AppLayout />,
        children: [
          { path: "/dasbor", element: <Dasbor /> },
          { path: "/unggah", element: <Unggah /> },
          { path: "/job/:id", element: <Job /> },
          { path: "/kredit", element: <Kredit /> },
        ],
      },
      { path: "*", element: <NotFound /> },
    ],
  },
]);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
