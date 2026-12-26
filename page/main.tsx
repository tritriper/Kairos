import '@fontsource-variable/overpass';
import './style.css';
import './explore/explore.css';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, Outlet, RouterProvider, ScrollRestoration } from 'react-router';
import { dataRoute } from './data.tsx';
import { Detail } from './explore/Detail.tsx';
import { Explorer } from './explore/Explorer.tsx';
import { Login } from './Login.tsx';
import { Sources } from './Sources.tsx';

const router = createBrowserRouter([
  {
    element: <><Outlet /><ScrollRestoration /></>,
    children: [
      { path: '/code', Component: Login },
      { path: '/sources', Component: Sources },
      { ...dataRoute, children: [{ path: '/', Component: Explorer }, { path: '/fiche/:id', Component: Detail }] },
      { path: '*', element: <Navigate to="/" replace /> },
    ],
  },
]);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <RouterProvider router={router} />
  </StrictMode>,
);
