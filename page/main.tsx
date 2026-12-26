import '@fontsource-variable/overpass';
import './style.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { Login } from './Login.tsx';
import { Sources } from './Sources.tsx';

const router = createBrowserRouter([
  { path: '/code', Component: Login },
  { path: '/sources', Component: Sources },
  { path: '*', element: <Navigate to="/sources" replace /> },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
